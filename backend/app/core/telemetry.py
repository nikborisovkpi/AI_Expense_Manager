"""Privacy-safe AI observability trace recorder (Logfire / Langfuse compatible)."""

from __future__ import annotations

from collections import deque
from datetime import UTC, datetime
from typing import Any

from app.core.config import Settings

FORBIDDEN_TRACE_SUBSTRINGS = (
    "image",
    "receipt_text",
    "raw_receipt",
    "prompt",
    "secret",
    "api_key",
    "token",
    "authorization",
    "password",
)


def _sanitize_metadata(metadata: dict[str, Any] | None) -> dict[str, Any]:
    if not metadata:
        return {}
    safe: dict[str, Any] = {}
    for key, val in metadata.items():
        lowered = key.lower()
        if any(bad in lowered for bad in FORBIDDEN_TRACE_SUBSTRINGS):
            continue
        if isinstance(val, (str, int, float, bool)) or val is None:
            safe[key] = str(val)[:120] if isinstance(val, str) else val
    return safe


class TelemetryRecorder:
    """Records safe operational AI metrics without storing receipt images, text, or prompts."""

    def __init__(self, settings: Settings, *, max_buffer: int = 200) -> None:
        self._settings = settings
        self._buffer: deque[dict[str, Any]] = deque(maxlen=max_buffer)

    @property
    def recent_traces(self) -> list[dict[str, Any]]:
        return list(self._buffer)

    def record_ai_trace(
        self,
        *,
        run_type: str,
        model_name: str,
        prompt_version: str,
        tool_names: list[str],
        input_tokens: int,
        output_tokens: int,
        latency_ms: int,
        outcome: str,
        metadata: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        span = {
            "timestamp": datetime.now(UTC).isoformat(),
            "run_type": run_type,
            "model_name": model_name,
            "prompt_version": prompt_version,
            "tool_names": list(tool_names),
            "input_tokens": input_tokens,
            "output_tokens": output_tokens,
            "total_tokens": input_tokens + output_tokens,
            "latency_ms": latency_ms,
            "outcome": outcome,
            "provider_exporter": (
                "logfire"
                if self._settings.logfire_token
                else ("langfuse" if self._settings.langfuse_public_key else "local_ring_buffer")
            ),
            "metadata": _sanitize_metadata(metadata),
        }
        self._buffer.append(span)
        return span
