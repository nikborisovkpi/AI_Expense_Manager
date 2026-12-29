"""In-memory PDF to PNG converter with strict page & dimension bounds (R02)."""

from __future__ import annotations

import io
import math

import pypdfium2 as pdfium

from app.core.errors import BadRequestError

MAX_PDF_PAGES = 10
MAX_PDF_PAGE_DIM_PT = 5_000.0  # ~1.76 m (A4 is 595x842 pt; rejects giant-page PDF bombs)
MAX_PDF_RENDER_SIDE_PX = 2048
MAX_PDF_RENDER_PIXELS = 4_500_000


def validate_pdf_bytes(
    pdf_bytes: bytes,
    *,
    max_pages: int = MAX_PDF_PAGES,
    max_page_dim_pt: float = MAX_PDF_PAGE_DIM_PT,
) -> int:
    """Validate PDF structure, page count, and page dimensions without rendering."""
    try:
        doc = pdfium.PdfDocument(pdf_bytes)
    except Exception as exc:
        raise BadRequestError("Invalid or corrupted PDF file.") from exc

    try:
        page_count = len(doc)
        if page_count < 1:
            raise BadRequestError("PDF file contains no pages.")
        if page_count > max_pages:
            raise BadRequestError(
                f"PDF exceeds maximum allowed page count ({max_pages} pages).",
                details={"page_count": page_count, "max_pages": max_pages},
            )
        for idx in range(page_count):
            page = doc[idx]
            try:
                width_pt, height_pt = page.get_size()
            finally:
                page.close()
            if width_pt <= 0 or height_pt <= 0 or max(width_pt, height_pt) > max_page_dim_pt:
                raise BadRequestError(
                    "PDF page dimensions exceed allowed limits.",
                    details={
                        "page_index": idx,
                        "width_pt": round(width_pt, 2),
                        "height_pt": round(height_pt, 2),
                        "max_page_dim_pt": max_page_dim_pt,
                    },
                )
        return page_count
    finally:
        doc.close()


def render_pdf_bytes_to_png_pages(
    pdf_bytes: bytes,
    *,
    max_pages: int = 5,
    scale: float = 2.0,
) -> list[bytes]:
    """Render up to `max_pages` of a validated PDF into bounded PNG byte buffers in memory."""
    validate_pdf_bytes(pdf_bytes)

    doc = pdfium.PdfDocument(pdf_bytes)
    rendered: list[bytes] = []
    try:
        total_pages = min(len(doc), max_pages)
        for idx in range(total_pages):
            page = doc[idx]
            try:
                width_pt, height_pt = page.get_size()
                side_cap_scale = MAX_PDF_RENDER_SIDE_PX / max(width_pt, height_pt)
                area_cap_scale = math.sqrt(MAX_PDF_RENDER_PIXELS / (width_pt * height_pt))
                effective_scale = min(scale, side_cap_scale, area_cap_scale)
                effective_scale = max(effective_scale, 0.1)

                bitmap = page.render(scale=effective_scale)
                try:
                    pil_image = bitmap.to_pil()
                    try:
                        buf = io.BytesIO()
                        pil_image.save(buf, format="PNG")
                        rendered.append(buf.getvalue())
                    finally:
                        pil_image.close()
                finally:
                    bitmap.close()
            finally:
                page.close()
    finally:
        doc.close()
    return rendered
