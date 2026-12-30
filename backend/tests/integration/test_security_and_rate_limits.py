"""Tests for R08 (per-user rate limiting) and R09 (Origin & Host guards)."""

from __future__ import annotations

import io
import time
import uuid

import jwt
import pytest
from httpx import ASGITransport, AsyncClient
from PIL import Image
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.ai.agents.shopping_agent import AgentTurnStep, ScriptedAgentModelRunner
from app.core.config import Settings
from app.core.rate_limit import SlidingWindowRateLimiter
from app.main import create_app
from app.services.profile_service import bootstrap_local_profile
from app.services.storage_service import InMemoryPrivateStorage

TEST_JWT_SECRET = "wave1-rate-limit-test-secret-key-at-least-32-bytes"


def _make_jwt(email: str) -> str:
    now = int(time.time())
    return jwt.encode(
        {
            "sub": str(uuid.uuid4()),
            "aud": "authenticated",
            "role": "authenticated",
            "email": email,
            "exp": now + 3600,
            "iat": now,
            "user_metadata": {"display_name": email.split("@")[0], "email_verified": True},
        },
        TEST_JWT_SECRET,
        algorithm="HS256",
    )


def _tiny_png() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (2, 2), color=(12, 34, 56)).save(buf, format="PNG")
    return buf.getvalue()


@pytest.mark.asyncio
async def test_per_user_rate_limit_isolation_for_agent_chat(
    session_factory: async_sessionmaker[AsyncSession],
) -> None:
    settings = Settings(
        _env_file=None,
        environment="test",
        auth_required=True,
        supabase_jwt_secret=TEST_JWT_SECRET,
    )
    runner = ScriptedAgentModelRunner({"hello": [AgentTurnStep(assistant_text="Hi there!")]})
    app = create_app(
        settings=settings,
        session_factory=session_factory,
        storage_service=InMemoryPrivateStorage(),
        agent_runner=runner,
    )
    app.state.rate_limiter = SlidingWindowRateLimiter(max_requests=1, window_seconds=60.0)

    headers_a = {"Authorization": f"Bearer {_make_jwt('user-a@example.com')}"}
    headers_b = {"Authorization": f"Bearer {_make_jwt('user-b@example.com')}"}

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        first_a = await client.post(
            "/api/v1/agent/chat", json={"message": "hello"}, headers=headers_a
        )
        assert first_a.status_code == 200

        second_a = await client.post(
            "/api/v1/agent/chat", json={"message": "hello"}, headers=headers_a
        )
        assert second_a.status_code == 429

        # User B is completely unaffected by User A exhausting their limit
        first_b = await client.post(
            "/api/v1/agent/chat", json={"message": "hello"}, headers=headers_b
        )
        assert first_b.status_code == 200


@pytest.mark.asyncio
async def test_origin_and_host_guards_block_untrusted_requests(
    session_factory: async_sessionmaker[AsyncSession],
) -> None:
    await bootstrap_local_profile(session_factory)
    settings = Settings(
        _env_file=None,
        environment="test",
        cors_origins="http://localhost:3000",
        allowed_hosts="localhost,127.0.0.1,test",
    )
    app = create_app(
        settings=settings,
        session_factory=session_factory,
        storage_service=InMemoryPrivateStorage(),
    )

    png = _tiny_png()

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # Foreign Origin on mutating upload -> 403
        bad_origin = await client.post(
            "/api/v1/receipts/upload",
            headers={"Origin": "https://evil.example"},
            files={"file": ("evil.png", png, "image/png")},
        )
        assert bad_origin.status_code == 403
        assert bad_origin.json()["error"]["code"] == "forbidden"

        # Foreign Host -> 400
        bad_host = await client.get(
            "/api/v1/health",
            headers={"Host": "evil.example"},
        )
        assert bad_host.status_code == 400

        # Allowed local Origin -> 201
        ok_origin = await client.post(
            "/api/v1/receipts/upload",
            headers={"Origin": "http://localhost:3000"},
            files={"file": ("ok.png", png, "image/png")},
        )
        assert ok_origin.status_code == 201
