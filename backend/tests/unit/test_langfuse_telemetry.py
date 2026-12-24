"""Unit and integration tests for Langfuse SDK summary trace telemetry."""

from __future__ import annotations

import json
import uuid
from typing import Any

from langfuse import Langfuse
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.ai.agents.shopping_agent import (
    AgentTurnStep,
    ScriptedAgentModelRunner,
    stream_agent_chat_sse,
)
from app.core.config import Settings
from app.core.errors import AppError
from app.core.telemetry import TelemetryRecorder
from app.db.seed import seed_reference_data
from app.services.profile_service import bootstrap_local_profile


def _make_langfuse_with_memory_exporter(public_key: str) -> tuple[Langfuse, InMemorySpanExporter]:
    exporter = InMemorySpanExporter()
    client = Langfuse(
        public_key=public_key,
        secret_key="sk-lf-unit-test",
        span_exporter=exporter,
        environment="development",
    )
    return client, exporter


def test_telemetry_recorder_emits_single_summary_trace_to_langfuse_sdk() -> None:
    pk = f"pk-lf-test-{uuid.uuid4().hex[:8]}"
    client, exporter = _make_langfuse_with_memory_exporter(pk)
    settings = Settings(
        _env_file=None,
        ENVIRONMENT="development",
        LANGFUSE_PUBLIC_KEY=pk,
        LANGFUSE_SECRET_KEY="sk-lf-unit-test",
        LANGFUSE_HOST="https://cloud.langfuse.com",
    )
    recorder = TelemetryRecorder(settings, langfuse_client=client)

    span_record = recorder.record_ai_trace(
        run_type="agent_chat",
        model_name="anthropic/claude-sonnet-4.6",
        prompt_version="assistant_v1",
        tool_names=["get_spending_summary"],
        input_tokens=120,
        output_tokens=45,
        latency_ms=340,
        outcome="ok",
        metadata={
            "conversation_id": "conv-abc-123",
            "raw_receipt_text": "SECRET RECEIPT TEXT",
            "image_base64": "iVBORw0KGgo...",
            "full_prompt": "SYSTEM PROMPT SECRET",
            "api_key": "sk-or-secret",
        },
    )
    recorder.flush()

    assert span_record["provider_exporter"] == "langfuse"
    finished = exporter.get_finished_spans()
    assert len(finished) == 1

    otel_span = finished[0]
    attrs = dict(otel_span.attributes or {})
    assert otel_span.name == "agent_chat"
    assert attrs["langfuse.observation.type"] == "generation"
    assert attrs["langfuse.observation.model.name"] == "anthropic/claude-sonnet-4.6"
    assert attrs["session.id"] == "conv-abc-123"
    assert attrs["langfuse.observation.level"] == "DEFAULT"
    assert attrs["langfuse.trace.name"] == "agent_chat"
    assert json.loads(str(attrs["langfuse.observation.usage_details"])) == {
        "input": 120,
        "output": 45,
        "total": 165,
    }
    assert "langfuse.observation.input" not in attrs
    assert "langfuse.observation.output" not in attrs

    serialized_attrs = str(attrs)
    assert "SECRET RECEIPT TEXT" not in serialized_attrs
    assert "iVBORw0KGgo" not in serialized_attrs
    assert "SYSTEM PROMPT SECRET" not in serialized_attrs
    assert "sk-or-secret" not in serialized_attrs

    recorder.shutdown()


def test_telemetry_recorder_initializes_langfuse_from_settings_only_when_configured(
    monkeypatch: Any,
) -> None:
    captured_kwargs: list[dict[str, Any]] = []

    class FakeLangfuse:
        def __init__(self, **kwargs: Any) -> None:
            captured_kwargs.append(kwargs)

        def start_observation(self, **_kwargs: Any) -> Any:
            class _Obs:
                def end(self, *, end_time: int | None = None) -> None:
                    _ = end_time

            return _Obs()

        def flush(self) -> None:
            pass

        def shutdown(self) -> None:
            pass

    monkeypatch.setattr("app.core.telemetry.Langfuse", FakeLangfuse)

    # Test environment skips real Langfuse client creation
    test_env_recorder = TelemetryRecorder(
        Settings(
            _env_file=None,
            ENVIRONMENT="test",
            LANGFUSE_PUBLIC_KEY="pk-lf-1",
            LANGFUSE_SECRET_KEY="sk-lf-1",
        )
    )
    test_env_recorder.record_ai_trace(
        run_type="agent_chat",
        model_name="m",
        prompt_version="v1",
        tool_names=[],
        input_tokens=1,
        output_tokens=1,
        latency_ms=10,
        outcome="ok",
    )
    assert captured_kwargs == []

    # Missing secret key stays local_ring_buffer
    missing_secret = TelemetryRecorder(
        Settings(
            _env_file=None,
            ENVIRONMENT="development",
            LANGFUSE_PUBLIC_KEY="pk-lf-1",
            LANGFUSE_SECRET_KEY="",
        )
    )
    missing_span = missing_secret.record_ai_trace(
        run_type="agent_chat",
        model_name="m",
        prompt_version="v1",
        tool_names=[],
        input_tokens=1,
        output_tokens=1,
        latency_ms=10,
        outcome="ok",
    )
    assert missing_span["provider_exporter"] == "local_ring_buffer"
    assert captured_kwargs == []

    # Development environment with both keys initializes Langfuse with base_url
    dev_recorder = TelemetryRecorder(
        Settings(
            _env_file=None,
            ENVIRONMENT="development",
            LANGFUSE_PUBLIC_KEY="pk-lf-dev",
            LANGFUSE_SECRET_KEY="sk-lf-dev",
            LANGFUSE_HOST="https://us.cloud.langfuse.com",
        )
    )
    dev_span = dev_recorder.record_ai_trace(
        run_type="agent_chat",
        model_name="m",
        prompt_version="v1",
        tool_names=[],
        input_tokens=1,
        output_tokens=1,
        latency_ms=10,
        outcome="ok",
    )
    assert dev_span["provider_exporter"] == "langfuse"
    assert len(captured_kwargs) == 1
    assert captured_kwargs[0]["public_key"] == "pk-lf-dev"
    assert captured_kwargs[0]["secret_key"] == "sk-lf-dev"
    assert captured_kwargs[0]["base_url"] == "https://us.cloud.langfuse.com"
    assert captured_kwargs[0]["environment"] == "development"


async def test_shopping_agent_emits_single_summary_trace_on_success_and_error(
    session_factory: async_sessionmaker[AsyncSession],
) -> None:
    pk = f"pk-lf-agent-{uuid.uuid4().hex[:8]}"
    client, exporter = _make_langfuse_with_memory_exporter(pk)
    settings = Settings(
        _env_file=None,
        ENVIRONMENT="development",
        LANGFUSE_PUBLIC_KEY=pk,
        LANGFUSE_SECRET_KEY="sk-lf-unit-test",
    )
    recorder = TelemetryRecorder(settings, langfuse_client=client)

    async with session_factory() as session:
        await seed_reference_data(session)
    profile = await bootstrap_local_profile(session_factory)

    runner = ScriptedAgentModelRunner(
        steps_by_prompt={
            "Summary check": [
                AgentTurnStep(
                    tool_calls=[
                        {
                            "id": "tc_1",
                            "name": "get_spending_summary",
                            "arguments": {"period": "this_month", "currency": "RON"},
                        }
                    ],
                    model_used="anthropic/claude-sonnet-4.6",
                    input_tokens=50,
                    output_tokens=20,
                ),
                AgentTurnStep(
                    assistant_text="You spent 0.00 RON this month.",
                    model_used="anthropic/claude-sonnet-4.6",
                    input_tokens=80,
                    output_tokens=25,
                ),
            ]
        }
    )

    async with session_factory() as session:
        frames = [
            frame
            async for frame in stream_agent_chat_sse(
                session=session,
                profile=profile,
                settings=settings,
                user_message="Summary check",
                conversation_id=None,
                runner=runner,
                telemetry=recorder,
            )
        ]
    assert any("event: done" in f for f in frames)

    class FailingRunner:
        async def next_step(
            self,
            *,
            messages: list[dict[str, Any]],
            tools: list[dict[str, Any]],
        ) -> AgentTurnStep:
            _ = (messages, tools)
            raise AppError(
                status_code=503,
                code="ai_provider_unavailable",
                message="Upstream unavailable",
            )

    async with session_factory() as session:
        err_frames = [
            frame
            async for frame in stream_agent_chat_sse(
                session=session,
                profile=profile,
                settings=settings,
                user_message="Trigger error",
                conversation_id=None,
                runner=FailingRunner(),
                telemetry=recorder,
            )
        ]
    assert any("event: error" in f for f in err_frames)

    recorder.flush()
    spans = exporter.get_finished_spans()
    # Strictly 1 summary trace per request (2 requests -> 2 spans)
    assert len(spans) == 2

    ok_attrs = dict(spans[0].attributes or {})
    assert ok_attrs["langfuse.observation.level"] == "DEFAULT"
    assert json.loads(str(ok_attrs["langfuse.observation.usage_details"])) == {
        "input": 130,
        "output": 45,
        "total": 175,
    }
    assert json.loads(str(ok_attrs["langfuse.observation.metadata.tool_names"])) == [
        "get_spending_summary"
    ]

    err_attrs = dict(spans[1].attributes or {})
    assert err_attrs["langfuse.observation.level"] == "ERROR"
    assert err_attrs["langfuse.observation.status_message"] == "ai_provider_unavailable"
    assert json.loads(str(err_attrs["langfuse.observation.metadata.outcome"])) == "error"

    recorder.shutdown()
