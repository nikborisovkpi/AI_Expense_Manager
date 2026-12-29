"""Streaming upload size guard that rejects oversized files before full RAM buffering (R04)."""

from __future__ import annotations

from fastapi import Request, UploadFile

from app.core.errors import PayloadTooLargeError

_MULTIPART_HEADER_OVERHEAD_BYTES = 1 * 1024 * 1024  # 1 MB allowance for multipart boundaries
_DEFAULT_CHUNK_SIZE = 64 * 1024  # 64 KB


async def read_upload_limited(
    request: Request,
    file: UploadFile,
    *,
    max_bytes: int,
    label: str = "File",
    chunk_size: int = _DEFAULT_CHUNK_SIZE,
) -> bytes:
    """Read an UploadFile in chunks and abort immediately if it exceeds max_bytes."""
    max_mb = max(1, max_bytes // (1024 * 1024))
    content_length_raw = request.headers.get("content-length")
    if content_length_raw is not None:
        try:
            content_length = int(content_length_raw)
        except ValueError:
            content_length = -1
        if content_length > max_bytes + _MULTIPART_HEADER_OVERHEAD_BYTES:
            raise PayloadTooLargeError(
                f"{label} exceeds maximum allowed size ({max_mb} MB).",
                details={"max_bytes": max_bytes, "content_length": content_length},
            )

    buf = bytearray()
    total = 0
    while True:
        chunk = await file.read(chunk_size)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise PayloadTooLargeError(
                f"{label} exceeds maximum allowed size ({max_mb} MB).",
                details={"max_bytes": max_bytes},
            )
        buf.extend(chunk)
    return bytes(buf)
