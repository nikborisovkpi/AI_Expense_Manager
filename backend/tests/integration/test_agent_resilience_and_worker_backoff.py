"""Tests for R12 (3 tool retries + fallback), R17 (0.5s retry backoff), R18 (token accounting)."""

from __future__ import annotations

import asyncio
import io
import json
import uuid
from decimal import Decimal
from typing import Any

import pytest
from httpx import ASGITransport, AsyncClient
from PIL import Image
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.ai.agents.shopping_agent import (
    TOOL_ERROR_FALLBACK_MESSAGE,
    AgentTurnStep,
    ScriptedAgentModelRunner,
)
from app.ai.receipt.schemas import ExtractedLineItem, ExtractedReceiptPayload
from app.core.config import Settings
from app.db.seed import seed_reference_data
from app.main import create_app
from app.models.agent import AIUsageDaily, Message
from app.models.receipt import Receipt
from app.services.profile_service import bootstrap_local_profile
from app.services.storage_service import InMemoryPrivateStorage
from app.workers.receipt_worker import process_single_queued_receipt


def _tiny_png(color: tuple[int, int, int] = (10, 20, 30)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (2, 2), color=color).save(buf, format="PNG")
    return buf.getvalue()


def _parse_sse(raw_text: str) -> list[tuple[str, dict[str, Any]]]:
    events: list[tuple[str, dict[str, Any]]] = []
    for block in raw_text.strip().split("\n\n"):
        if not block.strip():
            continue
        evt_name = "message"
        data_lines: list[str] = []
        for line in block.splitlines():
            if line.startswith("event:"):
                evt_name = line.split(":", 1)[1].strip()
            elif line.startswith("data:"):
                data_lines.append(line.split(":", 1)[1].strip())
        if data_lines:
            events.append((evt_name, json.loads("\n".join(data_lines))))
    return events


@pytest.mark.asyncio
async def test_r12_model_self_corrects_tool_error_and_falls_back_after_3_errors(
    session_factory: async_sessionmaker[AsyncSession],
) -> None:
    await bootstrap_local_profile(session_factory)
    settings = Settings(_env_file=None, environment="test")

    # Case 1: Bad UUID on attempt 1 -> model receives tool error JSON -> succeeds on step 2
    # Case 2: 3 consecutive tool errors (unknown tool, missing product_id, bad budget) -> fallback
    runner = ScriptedAgentModelRunner(
        {
            "self-correct": [
                AgentTurnStep(
                    tool_calls=[
                        {
                            "id": "tc-1",
                            "name": "get_product_price_history",
                            "arguments": {"product_id": "not-a-uuid"},
                        }
                    ],
                    input_tokens=100,
                    output_tokens=50,
                ),
                AgentTurnStep(
                    assistant_text="Corrected and answered cleanly.",
                    input_tokens=80,
                    output_tokens=40,
                ),
            ],
            "triple-fail": [
                AgentTurnStep(
                    tool_calls=[{"id": "f1", "name": "nonexistent_tool", "arguments": {}}],
                    input_tokens=60,
                    output_tokens=20,
                ),
                AgentTurnStep(
                    tool_calls=[{"id": "f2", "name": "get_product_price_history", "arguments": {}}],
                    input_tokens=60,
                    output_tokens=20,
                ),
                AgentTurnStep(
                    tool_calls=[
                        {
                            "id": "f3",
                            "name": "create_budget",
                            "arguments": {"amount": -50, "currency": "INVALID"},
                        }
                    ],
                    input_tokens=60,
                    output_tokens=20,
                ),
            ],
        }
    )

    app = create_app(
        settings=settings,
        session_factory=session_factory,
        storage_service=InMemoryPrivateStorage(),
        agent_runner=runner,
    )

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # 1. Self-correction succeeds
        res_ok = await client.post("/api/v1/agent/chat", json={"message": "self-correct"})
        assert res_ok.status_code == 200
        evts_ok = _parse_sse(res_ok.text)
        msg_ok = next(d for e, d in evts_ok if e == "message")
        assert msg_ok["content"] == "Corrected and answered cleanly."

        # 2. Triple failure returns Ukrainian fallback message and saves to history
        res_fb = await client.post("/api/v1/agent/chat", json={"message": "triple-fail"})
        assert res_fb.status_code == 200
        evts_fb = _parse_sse(res_fb.text)
        evt_names = [e for e, _ in evts_fb]
        assert "message" in evt_names
        assert "done" in evt_names
        msg_fb = next(d for e, d in evts_fb if e == "message")
        assert msg_fb["content"] == TOOL_ERROR_FALLBACK_MESSAGE
        conv_id = uuid.UUID(msg_fb["conversation_id"])

    async with session_factory() as session:
        saved_msgs = list(
            (
                await session.scalars(
                    select(Message).where(
                        Message.conversation_id == conv_id, Message.role == "assistant"
                    )
                )
            ).all()
        )
        assert len(saved_msgs) == 1
        assert saved_msgs[0].content == TOOL_ERROR_FALLBACK_MESSAGE

        # R18: Tokens from BOTH chats (270 + 240 = 510) were recorded
        usage = await session.scalar(select(AIUsageDaily))
        assert usage is not None
        assert usage.total_tokens == 510


@pytest.mark.asyncio
async def test_r17_r18_receipt_retry_backoff_rate_limit_and_token_accounting(
    session_factory: async_sessionmaker[AsyncSession],
) -> None:
    async with session_factory() as session:
        await seed_reference_data(session)
    profile = await bootstrap_local_profile(session_factory)
    storage = InMemoryPrivateStorage()

    # Upload 2 receipts into storage
    rec1_id = uuid.uuid4()
    rec2_id = uuid.uuid4()
    await storage.upload(
        bucket="receipts",
        path=f"{profile.id}/{rec1_id}.png",
        data=_tiny_png((1, 1, 1)),
        content_type="image/png",
    )
    await storage.upload(
        bucket="receipts",
        path=f"{profile.id}/{rec2_id}.png",
        data=_tiny_png((2, 2, 2)),
        content_type="image/png",
    )
    async with session_factory() as session:
        session.add_all(
            [
                Receipt(
                    id=rec1_id,
                    user_id=profile.id,
                    storage_path=f"{profile.id}/{rec1_id}.png",
                    file_type="image/png",
                    file_size_bytes=100,
                    file_hash="1" * 64,
                    status="queued",
                ),
                Receipt(
                    id=rec2_id,
                    user_id=profile.id,
                    storage_path=f"{profile.id}/{rec2_id}.png",
                    file_type="image/png",
                    file_size_bytes=100,
                    file_hash="2" * 64,
                    status="queued",
                ),
            ]
        )
        await session.commit()

    class _FlakyExtractor:
        def __init__(self) -> None:
            self.calls = 0

        async def extract_receipt(
            self, images: list[bytes]
        ) -> tuple[ExtractedReceiptPayload, dict[str, Any], str, str]:
            _ = images
            self.calls += 1
            if self.calls == 1:
                raise RuntimeError("Transient OpenRouter 503")
            payload = ExtractedReceiptPayload(
                store_name="Lidl",
                purchase_date="2026-12-20",
                currency="RON",
                subtotal=Decimal("10.00"),
                total=Decimal("10.00"),
                items=[
                    ExtractedLineItem(
                        raw_name="Lapte",
                        normalized_name="Lapte",
                        unit_price=Decimal("10.00"),
                        total_price=Decimal("10.00"),
                    )
                ],
            )
            raw = {"usage": {"prompt_tokens": 4000, "completion_tokens": 900}}
            return payload, raw, "test-vision", "v2"

    settings = Settings(
        _env_file=None,
        environment="test",
        receipt_retry_delay_seconds=0.5,
        ai_daily_token_budget=10_000,
    )
    extractor = _FlakyExtractor()

    # Attempt 1 on rec1 fails transiently -> queued with ~0.5s backoff
    await process_single_queued_receipt(
        session_factory=session_factory,
        storage=storage,
        settings=settings,
        extractor=extractor,
    )
    async with session_factory() as session:
        r1 = await session.scalar(select(Receipt).where(Receipt.id == rec1_id))
        assert r1 is not None
        assert r1.status == "queued"
        assert r1.attempt_count == 1
        assert r1.next_retry_at is not None

    # Immediately (during rec1's 0.5s pause), worker claims and succeeds on rec2!
    await process_single_queued_receipt(
        session_factory=session_factory,
        storage=storage,
        settings=settings,
        extractor=extractor,
    )
    async with session_factory() as session:
        r2 = await session.scalar(select(Receipt).where(Receipt.id == rec2_id))
        assert r2 is not None
        assert r2.status in ("extracted", "needs_review")

        # R18: 4900 tokens from rec2 recorded immediately
        usage = await session.scalar(select(AIUsageDaily))
        assert usage is not None
        assert usage.total_tokens == 4900

    # Wait 0.55s for rec1 backoff to elapse, then rec1 retries and succeeds
    await asyncio.sleep(0.55)
    await process_single_queued_receipt(
        session_factory=session_factory,
        storage=storage,
        settings=settings,
        extractor=extractor,
    )
    async with session_factory() as session:
        r1_after = await session.scalar(select(Receipt).where(Receipt.id == rec1_id))
        assert r1_after is not None
        assert r1_after.status in ("extracted", "needs_review")
        usage = await session.scalar(select(AIUsageDaily))
        assert usage is not None
        assert usage.total_tokens == 9800

    # R17 + R18: Add rec3 when daily token budget is exhausted (cap=9800) ->
    # RateLimitError does NOT burn attempt_count and does NOT call extractor
    rec3_id = uuid.uuid4()
    await storage.upload(
        bucket="receipts",
        path=f"{profile.id}/{rec3_id}.png",
        data=_tiny_png((3, 3, 3)),
        content_type="image/png",
    )
    async with session_factory() as session:
        session.add(
            Receipt(
                id=rec3_id,
                user_id=profile.id,
                storage_path=f"{profile.id}/{rec3_id}.png",
                file_type="image/png",
                file_size_bytes=100,
                file_hash="3" * 64,
                status="queued",
            )
        )
        await session.commit()

    capped_settings = Settings(
        _env_file=None,
        environment="test",
        ai_daily_token_budget=9800,
    )
    calls_before = extractor.calls
    await process_single_queued_receipt(
        session_factory=session_factory,
        storage=storage,
        settings=capped_settings,
        extractor=extractor,
    )
    assert extractor.calls == calls_before  # Model was never called!
    async with session_factory() as session:
        r3 = await session.scalar(select(Receipt).where(Receipt.id == rec3_id))
        assert r3 is not None
        assert r3.status == "queued"
        assert r3.attempt_count == 0  # Daily limit refusal did NOT count as an attempt!
