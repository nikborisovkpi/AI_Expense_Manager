"""Privacy-safe AI observability trace recorder (Logfire / Langfuse compatible)."""

from __future__ import annotations

import logging
import time
from collections import deque
from datetime import UTC, datetime
from typing import Any

from langfuse import Langfuse, propagate_attributes

from app.core.config import Settings

logger = logging.getLogger(__name__)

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


def _normalize_langfuse_environment(environment: str) -> str | None:
    normalized = environment.strip().lower()
    if (
        not normalized
        or len(normalized) > 40
        or normalized.startswith("langfuse")
        or not all(ch.isalnum() or ch in ("-", "_") for ch in normalized)
    ):
        return None
    return normalized


class TelemetryRecorder:
    """Records safe operational AI metrics without storing receipt images, text, or prompts."""

    def __init__(
        self,
        settings: Settings,
        *,
        max_buffer: int = 200,
        langfuse_client: Langfuse | None = None,
    ) -> None:
        self._settings = settings
        self._buffer: deque[dict[str, Any]] = deque(maxlen=max_buffer)
        self._langfuse: Langfuse | None = langfuse_client
        self._langfuse_init_attempted: bool = langfuse_client is not None

    @property
    def recent_traces(self) -> list[dict[str, Any]]:
        return list(self._buffer)

    def _resolve_provider_exporter(self) -> str:
        if self._settings.logfire_token:
            return "logfire"
        if self._settings.langfuse_public_key and self._settings.langfuse_secret_key:
            return "langfuse"
        return "local_ring_buffer"

    def _get_langfuse_client(self) -> Langfuse | None:
        if self._langfuse is not None:
            return self._langfuse
        if self._langfuse_init_attempted:
            return None
        self._langfuse_init_attempted = True

        if self._settings.logfire_token:
            return None
        if not (self._settings.langfuse_public_key and self._settings.langfuse_secret_key):
            return None
        if self._settings.environment.strip().lower() == "test":
            return None

        try:
            self._langfuse = Langfuse(
                public_key=self._settings.langfuse_public_key,
                secret_key=self._settings.langfuse_secret_key,
                base_url=self._settings.langfuse_host,
                environment=_normalize_langfuse_environment(self._settings.environment),
                release=self._settings.app_version,
            )
        except Exception as exc:
            logger.warning("Failed to initialize Langfuse client: %s", type(exc).__name__)
            self._langfuse = None
        return self._langfuse

    def _emit_langfuse_trace(self, span: dict[str, Any]) -> None:
        client = self._get_langfuse_client()
        if client is None:
            return

        run_type = str(span["run_type"])
        model_name = str(span["model_name"])
        prompt_version = str(span["prompt_version"])
        input_tokens = max(0, int(span["input_tokens"]))
        output_tokens = max(0, int(span["output_tokens"]))
        latency_ms = max(0, int(span["latency_ms"]))
        outcome = str(span["outcome"])
        safe_metadata = dict(span["metadata"])
        raw_session_id = safe_metadata.get("conversation_id")
        session_id = str(raw_session_id)[:200] if raw_session_id else None

        obs_metadata: dict[str, Any] = {
            "run_type": run_type,
            "prompt_version": prompt_version,
            "tool_names": list(span["tool_names"]),
            "latency_ms": latency_ms,
            "outcome": outcome,
            **safe_metadata,
        }

        try:
            with propagate_attributes(
                session_id=session_id,
                version=prompt_version[:200] if prompt_version else None,
                tags=[f"run_type:{run_type}", f"outcome:{outcome}"],
                trace_name=run_type[:200],
            ):
                observation = client.start_observation(
                    name=run_type,
                    as_type="generation",
                    model=model_name,
                    version=prompt_version,
                    usage_details={
                        "input": input_tokens,
                        "output": output_tokens,
                        "total": input_tokens + output_tokens,
                    },
                    level="ERROR" if outcome == "error" else "DEFAULT",
                    status_message=(
                        str(safe_metadata.get("error_code") or outcome)
                        if outcome == "error"
                        else None
                    ),
                    metadata=obs_metadata,
                )
                end_time_ns = (
                    time.time_ns() + latency_ms * 1_000_000 if latency_ms > 0 else None
                )
                observation.end(end_time=end_time_ns)
        except Exception as exc:
            logger.warning("Failed to record Langfuse AI trace: %s", type(exc).__name__)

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
            "provider_exporter": self._resolve_provider_exporter(),
            "metadata": _sanitize_metadata(metadata),
        }
        self._buffer.append(span)
        if span["provider_exporter"] == "langfuse" or self._langfuse is not None:
            self._emit_langfuse_trace(span)
        return span

    def flush(self) -> None:
        if self._langfuse is None:
            return
        try:
            self._langfuse.flush()
        except Exception as exc:
            logger.warning("Failed to flush Langfuse client: %s", type(exc).__name__)

    def shutdown(self) -> None:
        if self._langfuse is None:
            return
        try:
            self._langfuse.shutdown()
        except Exception as exc:
            logger.warning("Failed to shut down Langfuse client: %s", type(exc).__name__)
