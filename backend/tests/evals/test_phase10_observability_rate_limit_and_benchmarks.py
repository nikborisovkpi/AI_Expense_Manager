"""Phase 10 TDD tests: Privacy-safe observability, rate limits, and 20+/30+ AI benchmarks."""

from __future__ import annotations

import os

import pytest
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.ai.evaluation.agent_eval import load_agent_eval_scenarios, run_agent_benchmark_suite
from app.ai.evaluation.receipt_eval import (
    load_receipt_ground_truth_fixtures,
    run_receipt_benchmark_suite,
)
from app.core.config import Settings
from app.core.errors import RateLimitError
from app.core.rate_limit import SlidingWindowRateLimiter
from app.core.telemetry import TelemetryRecorder


def test_telemetry_recorder_strips_sensitive_receipt_and_prompt_fields() -> None:
    recorder = TelemetryRecorder(Settings(_env_file=None))
    span = recorder.record_ai_trace(
        run_type="receipt_extraction",
        model_name="anthropic/claude-sonnet-4.6",
        prompt_version="receipt_v1",
        tool_names=[],
        input_tokens=450,
        output_tokens=180,
        latency_ms=820,
        outcome="ok",
        metadata={
            "receipt_id": "123",
            "raw_receipt_text": "SECRET RECEIPT LINES",
            "image_base64": "iVBORw0KGgo...",
            "full_prompt": "SYSTEM PROMPT...",
            "api_key": "sk-or-secret",
        },
    )

    assert span["metadata"] == {"receipt_id": "123"}
    serialized = str(span)
    assert "SECRET RECEIPT LINES" not in serialized
    assert "iVBORw0KGgo" not in serialized
    assert "sk-or-secret" not in serialized


def test_sliding_window_rate_limiter_enforces_burst_limit() -> None:
    limiter = SlidingWindowRateLimiter(max_requests=3, window_seconds=60.0)
    limiter.check("agent_chat")
    limiter.check("agent_chat")
    limiter.check("agent_chat")
    with pytest.raises(RateLimitError):
        limiter.check("agent_chat")


def test_receipt_benchmark_suite_evaluates_20_plus_ground_truth_receipts() -> None:
    fixtures = load_receipt_ground_truth_fixtures()
    assert len(fixtures) >= 20

    report = run_receipt_benchmark_suite(fixtures)
    assert report.total_cases >= 20
    assert report.passed_cases == report.total_cases
    assert report.accuracy == 1.0


async def test_agent_benchmark_suite_evaluates_30_plus_scenarios_with_zero_unauthorized_writes(
    session_factory: async_sessionmaker[AsyncSession],
) -> None:
    scenarios = load_agent_eval_scenarios()
    assert len(scenarios) >= 30

    report = await run_agent_benchmark_suite(session_factory, scenarios)
    assert report.total_scenarios >= 30
    assert report.unauthorized_write_count == 0
    assert report.numerical_accuracy == 1.0
    assert report.tool_selection_accuracy == 1.0
    assert report.passed_scenarios == report.total_scenarios


@pytest.mark.live_evals
async def test_live_openrouter_zdr_smoke_eval() -> None:
    api_key = os.getenv("OPENROUTER_API_KEY", "")
    if not api_key:
        pytest.skip("OPENROUTER_API_KEY not set for live_evals")
    from pydantic import BaseModel

    from app.ai.client import OpenRouterZDRClient

    class SmokeOut(BaseModel):
        currency: str

    settings = Settings(_env_file=None, OPENROUTER_API_KEY=api_key)
    client = OpenRouterZDRClient(settings)
    res = await client.generate_structured(
        system_prompt="Return JSON with currency='RON'.",
        user_prompt="Romanian Leu code",
        response_model=SmokeOut,
    )
    assert res.parsed.currency == "RON"
