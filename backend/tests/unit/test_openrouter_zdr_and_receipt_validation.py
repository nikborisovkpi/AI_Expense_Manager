"""Phase 5 unit tests: OpenRouter ZDR client, PDF render, SGR & arithmetic validation."""

from __future__ import annotations

from decimal import Decimal
from typing import Any

import httpx
import pypdfium2 as pdfium
import pytest
from pydantic import BaseModel

from app.ai.client import OpenRouterZDRClient
from app.ai.receipt.extractor import (
    RECEIPT_EXTRACTION_SYSTEM_PROMPT,
    OpenRouterReceiptVisionExtractor,
)
from app.ai.receipt.pdf_converter import render_pdf_bytes_to_png_pages
from app.ai.receipt.schemas import ExtractedLineItem, ExtractedReceiptPayload
from app.ai.receipt.validator import normalize_and_validate_extraction
from app.core.config import Settings
from app.core.errors import AppError


class SimpleStructuredOut(BaseModel):
    store: str
    total: Decimal


async def test_openrouter_client_enforces_zdr_on_primary_and_fallbacks() -> None:
    captured_requests: list[dict[str, Any]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        import json

        body = json.loads(request.content.decode("utf-8"))
        captured_requests.append(body)
        # Simulate primary Claude unavailable under strict parameter check; GPT fallback succeeds
        if body["model"] == "anthropic/claude-sonnet-5.5":
            return httpx.Response(
                404,
                json={"error": {"message": "No ZDR endpoints found for requested parameters"}},
            )
        return httpx.Response(
            200,
            json={
                "model": body["model"],
                "choices": [{"message": {"content": '{"store": "Kaufland", "total": "42.50"}'}}],
                "usage": {"prompt_tokens": 120, "completion_tokens": 25, "total_tokens": 145},
            },
        )

    settings = Settings(
        _env_file=None,
        OPENROUTER_API_KEY="test-or-key",
        OPENROUTER_MODEL="anthropic/claude-sonnet-5.5",
        OPENROUTER_FALLBACK_MODELS="openai/gpt-4.1-mini",
    )
    client = OpenRouterZDRClient(settings, transport=httpx.MockTransport(handler))
    result = await client.generate_structured(
        system_prompt="Extract summary.",
        user_prompt="Kaufland 42.50 RON",
        response_model=SimpleStructuredOut,
    )

    assert result.parsed.store == "Kaufland"
    assert result.parsed.total == Decimal("42.50")
    assert result.model_used == "openai/gpt-4.1-mini"
    assert len(captured_requests) == 2

    for req_body in captured_requests:
        assert req_body["provider"] == {
            "zdr": True,
            "data_collection": "deny",
            "require_parameters": True,
        }
        assert "response_format" in req_body


async def test_openrouter_client_fails_closed_when_all_zdr_models_fail() -> None:
    def failing_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(503, json={"error": {"message": "No ZDR provider available"}})

    settings = Settings(
        _env_file=None,
        OPENROUTER_API_KEY="test-or-key",
        OPENROUTER_MODEL="anthropic/claude-sonnet-5.5",
        OPENROUTER_FALLBACK_MODELS="openai/gpt-4.1-mini",
    )
    client = OpenRouterZDRClient(settings, transport=httpx.MockTransport(failing_handler))

    with pytest.raises(AppError) as exc_info:
        await client.generate_structured(
            system_prompt="Extract",
            user_prompt="Receipt",
            response_model=SimpleStructuredOut,
        )
    assert exc_info.value.status_code == 503


def test_pdf_converter_renders_in_memory_png_without_disk_writes() -> None:
    pdf = pdfium.PdfDocument.new()
    pdf.new_page(200, 300)
    import io

    buf = io.BytesIO()
    pdf.save(buf)
    pdf.close()

    pages = render_pdf_bytes_to_png_pages(buf.getvalue())
    assert len(pages) == 1
    assert pages[0].startswith(b"\x89PNG\r\n\x1a\n")


def test_sgr_separation_and_arithmetic_mismatch_detection() -> None:
    extracted = ExtractedReceiptPayload(
        store_name="Kaufland Romania",
        purchase_date="2026-11-14T18:20:00+02:00",
        currency="RON",
        subtotal=Decimal("10.00"),
        discounts_total=Decimal("0.00"),
        tax_total=Decimal("0.83"),
        container_deposit_total=Decimal("0.00"),
        rounding_adjustment=Decimal("0.00"),
        total=Decimal("11.00"),
        items=[
            ExtractedLineItem(
                raw_name="APA PLATA BORSEC 2L",
                normalized_name="Mineral Water 2L",
                brand="Borsec",
                category_slug="water",
                quantity=Decimal("2"),
                unit="piece",
                package_size=Decimal("2"),
                package_unit="l",
                unit_price=Decimal("5.00"),
                discount_amount=Decimal("0.00"),
                total_price=Decimal("10.00"),
                is_deposit_line=False,
                confidence=0.96,
            ),
            ExtractedLineItem(
                raw_name="GARANTIE SGR 2X0.50",
                normalized_name="SGR Deposit",
                quantity=Decimal("2"),
                unit="piece",
                package_size=Decimal("1"),
                package_unit="piece",
                unit_price=Decimal("0.50"),
                discount_amount=Decimal("0.00"),
                total_price=Decimal("1.00"),
                is_deposit_line=True,
                confidence=0.99,
            ),
        ],
    )

    clean_draft, warnings = normalize_and_validate_extraction(extracted)
    # SGR line separated out of product items into container_deposit_total = 1.00 RON
    assert len(clean_draft.items) == 1
    assert clean_draft.container_deposit_total == Decimal("1.00")
    assert warnings == []

    # Now introduce a 5.00 RON arithmetic discrepancy -> must flag total_mismatch warning
    bad_extracted = extracted.model_copy(update={"total": Decimal("16.00")})
    _, bad_warnings = normalize_and_validate_extraction(bad_extracted)
    warning_codes = {w.code for w in bad_warnings}
    assert "receipt_total_mismatch" in warning_codes


async def test_vision_extractor_normalizes_rotated_oversized_jpeg_with_matching_mime() -> None:
    import base64
    import io
    import json

    from PIL import Image

    # Simulate landscape 4000x3000 camera JPEG with EXIF Orientation=6 (90° CW -> upright portrait)
    raw_img = Image.new("RGB", (4000, 3000), color=(245, 245, 245))
    exif = raw_img.getexif()
    exif[274] = 6
    jpeg_buf = io.BytesIO()
    raw_img.save(jpeg_buf, format="JPEG", quality=95, exif=exif.tobytes())

    png_buf = io.BytesIO()
    Image.new("RGB", (400, 600), color=(255, 255, 255)).save(png_buf, format="PNG")

    captured_urls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        user_blocks = body["messages"][1]["content"]
        captured_urls.extend(
            block["image_url"]["url"] for block in user_blocks if block["type"] == "image_url"
        )
        return httpx.Response(
            200,
            json={
                "model": body["model"],
                "choices": [
                    {
                        "message": {
                            "content": json.dumps(
                                {
                                    "store_name": "Kaufland Romania",
                                    "branch_name": "Suceava",
                                    "store_cui": "RO15991149",
                                    "receipt_number": "34113",
                                    "purchase_date": "2026-11-08T12:25:14",
                                    "currency": "RON",
                                    "subtotal": 29.48,
                                    "discounts_total": 0.0,
                                    "tax_total": 5.12,
                                    "tax_included": True,
                                    "container_deposit_total": 0.0,
                                    "rounding_adjustment": 0.0,
                                    "total": 29.48,
                                    "items": [],
                                }
                            )
                        }
                    }
                ],
                "usage": {"prompt_tokens": 500, "completion_tokens": 80},
            },
        )

    settings = Settings(_env_file=None, OPENROUTER_API_KEY="test-or-key")
    client = OpenRouterZDRClient(settings, transport=httpx.MockTransport(handler))
    extractor = OpenRouterReceiptVisionExtractor(settings, client=client)

    await extractor.extract_receipt([jpeg_buf.getvalue(), png_buf.getvalue()])

    assert len(captured_urls) == 2
    assert captured_urls[0].startswith("data:image/jpeg;base64,")
    assert captured_urls[1].startswith("data:image/png;base64,")

    sent_jpeg_bytes = base64.b64decode(captured_urls[0].split(",", 1)[1])
    with Image.open(io.BytesIO(sent_jpeg_bytes)) as sent_im:
        assert sent_im.format == "JPEG"
        # Transposed from 4000x3000 + EXIF=6 to upright 1536x2048 portrait
        assert sent_im.size == (1536, 2048)
        assert sent_im.getexif().get(274) in (None, 1)

    assert "skin-care" in RECEIPT_EXTRACTION_SYSTEM_PROMPT
    assert "other-personal-care-products" in RECEIPT_EXTRACTION_SYSTEM_PROMPT


async def test_openrouter_client_builds_strict_compatible_json_schema_for_receipt_payload() -> None:
    import json

    captured_schemas: list[dict[str, Any]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        captured_schemas.append(body["response_format"]["json_schema"]["schema"])
        return httpx.Response(
            200,
            json={
                "model": body["model"],
                "choices": [{"message": {"content": '{"total": 29.48}'}}],
                "usage": {"prompt_tokens": 100, "completion_tokens": 20},
            },
        )

    settings = Settings(_env_file=None, OPENROUTER_API_KEY="test-or-key")
    client = OpenRouterZDRClient(settings, transport=httpx.MockTransport(handler))
    await client.generate_structured(
        system_prompt="Extract receipt",
        user_prompt="Kaufland 29.48 RON",
        response_model=ExtractedReceiptPayload,
    )

    assert len(captured_schemas) == 1
    root = captured_schemas[0]
    line_item = root["$defs"]["ExtractedLineItem"]
    forbidden_keys = {"default", "title", "maxLength", "minimum", "exclusiveMinimum", "maximum"}

    for obj_schema in (root, line_item):
        assert obj_schema["additionalProperties"] is False
        assert set(obj_schema["required"]) == set(obj_schema["properties"].keys())
        assert forbidden_keys.isdisjoint(obj_schema.keys())
        for prop_schema in obj_schema["properties"].values():
            assert forbidden_keys.isdisjoint(prop_schema.keys())
            for branch in prop_schema.get("anyOf", []):
                assert forbidden_keys.isdisjoint(branch.keys())
