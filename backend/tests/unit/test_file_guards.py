"""Tests for R02 (PDF/image bomb guards) and R04 (streaming size + avatar rate limits)."""

from __future__ import annotations

import io
import struct
import zlib
from typing import Any

import pypdfium2 as pdfium
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.ai.receipt.extractor import validate_image_bytes
from app.ai.receipt.pdf_converter import render_pdf_bytes_to_png_pages, validate_pdf_bytes
from app.api.uploads import read_upload_limited
from app.core.config import Settings
from app.core.errors import BadRequestError, PayloadTooLargeError
from app.core.rate_limit import SlidingWindowRateLimiter
from app.main import create_app
from app.services.profile_service import bootstrap_local_profile
from app.services.storage_service import InMemoryPrivateStorage


def _make_minimal_png_header(width: int, height: int) -> bytes:
    """Create a tiny valid PNG with arbitrary IHDR dimensions (e.g., 13000x13000)."""
    sig = b"\x89PNG\r\n\x1a\n"
    ihdr_data = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    ihdr_crc = zlib.crc32(b"IHDR" + ihdr_data) & 0xFFFFFFFF
    ihdr = struct.pack(">I", len(ihdr_data)) + b"IHDR" + ihdr_data + struct.pack(">I", ihdr_crc)
    iend_crc = zlib.crc32(b"IEND") & 0xFFFFFFFF
    iend = struct.pack(">I", 0) + b"IEND" + struct.pack(">I", iend_crc)
    return sig + ihdr + iend


def _make_pdf_bytes(*, pages: int = 1, width_pt: float = 595.0, height_pt: float = 842.0) -> bytes:
    doc = pdfium.PdfDocument.new()
    try:
        for _ in range(pages):
            doc.new_page(width_pt, height_pt)
        buf = io.BytesIO()
        doc.save(buf)
        return buf.getvalue()
    finally:
        doc.close()


def test_giant_png_header_rejected_without_decoding() -> None:
    bomb_png = _make_minimal_png_header(13_000, 13_000)
    with pytest.raises(BadRequestError, match="dimensions exceed"):
        validate_image_bytes(bomb_png)


def test_giant_pdf_page_rejected_without_rendering() -> None:
    giant_pdf = _make_pdf_bytes(pages=1, width_pt=20_000.0, height_pt=20_000.0)
    with pytest.raises(BadRequestError, match="dimensions exceed"):
        validate_pdf_bytes(giant_pdf)
    with pytest.raises(BadRequestError, match="dimensions exceed"):
        render_pdf_bytes_to_png_pages(giant_pdf)


def test_normal_five_page_a4_pdf_renders_cleanly() -> None:
    normal_pdf = _make_pdf_bytes(pages=5, width_pt=595.0, height_pt=842.0)
    pages = render_pdf_bytes_to_png_pages(normal_pdf, max_pages=5)
    assert len(pages) == 5
    assert all(p.startswith(b"\x89PNG") for p in pages)


@pytest.mark.asyncio
async def test_read_upload_limited_aborts_before_reading_entire_stream() -> None:
    class _CountingUploadFile:
        def __init__(self, total_chunks: int, chunk_size: int) -> None:
            self.total_chunks = total_chunks
            self.chunk_size = chunk_size
            self.chunks_read = 0

        async def read(self, size: int = -1) -> bytes:
            if self.chunks_read >= self.total_chunks:
                return b""
            self.chunks_read += 1
            return b"x" * (size if size > 0 else self.chunk_size)

    class _FakeRequest:
        headers: dict[str, str] = {}

    fake_file = _CountingUploadFile(total_chunks=50, chunk_size=1024)
    with pytest.raises(PayloadTooLargeError):
        await read_upload_limited(
            _FakeRequest(),  # type: ignore[arg-type]
            fake_file,  # type: ignore[arg-type]
            max_bytes=4096,
            chunk_size=1024,
        )
    # Must stop immediately after exceeding 4096 bytes (5 chunks), never reading all 50 chunks.
    assert fake_file.chunks_read == 5


@pytest.mark.asyncio
async def test_avatar_upload_enforces_size_limit_and_rate_limit(
    session_factory: async_sessionmaker[AsyncSession],
) -> None:
    await bootstrap_local_profile(session_factory)
    settings = Settings(
        _env_file=None,
        environment="test",
        avatar_max_file_size_bytes=1024,
    )
    app = create_app(
        settings=settings,
        session_factory=session_factory,
        storage_service=InMemoryPrivateStorage(),
    )
    app.state.rate_limiter = SlidingWindowRateLimiter(max_requests=2, window_seconds=60.0)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Oversized avatar (> 1024 bytes) -> 413 file_too_large
        oversized = await client.post(
            "/api/v1/profile/avatar",
            files={"file": ("big.png", b"x" * 2048, "image/png")},
        )
        assert oversized.status_code == 413
        body: dict[str, Any] = oversized.json()
        assert body["error"]["code"] == "file_too_large"

        # Second request consumes remaining rate-limit slot (returns 400 for invalid image bytes)
        second = await client.post(
            "/api/v1/profile/avatar",
            files={"file": ("bad.png", b"not-a-png", "image/png")},
        )
        assert second.status_code == 400

        # Third request triggers avatar rate limit -> 429
        third = await client.post(
            "/api/v1/profile/avatar",
            files={"file": ("bad2.png", b"not-a-png", "image/png")},
        )
        assert third.status_code == 429
        assert third.json()["error"]["code"] == "rate_limit_exceeded"
