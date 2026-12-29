"""Integration tests for Supabase Auth JWT, multi-user profiles, and file isolation."""

from __future__ import annotations

import asyncio
import io
import time
import uuid
from datetime import UTC, datetime
from decimal import Decimal

import jwt
import pytest
from httpx import ASGITransport, AsyncClient
from PIL import Image
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import Settings
from app.db.seed import seed_reference_data
from app.main import create_app
from app.models.profile import Profile
from app.models.purchase import Purchase
from app.services.profile_service import bootstrap_local_profile
from app.services.storage_service import InMemoryPrivateStorage

TEST_JWT_SECRET = "test-super-secret-supabase-jwt-key-at-least-32-bytes"


def _make_jwt(
    *,
    sub: str | None = None,
    email: str = "user@example.com",
    display_name: str | None = "Test User",
    secret: str = TEST_JWT_SECRET,
    exp_offset_seconds: int = 3600,
    aud: str = "authenticated",
) -> str:
    now = int(time.time())
    payload: dict[str, object] = {
        "sub": sub or str(uuid.uuid4()),
        "aud": aud,
        "role": "authenticated",
        "email": email,
        "exp": now + exp_offset_seconds,
        "iat": now,
        "user_metadata": {
            "display_name": display_name,
            "email_verified": True,
        },
    }
    return jwt.encode(payload, secret, algorithm="HS256")


def _tiny_png_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (2, 2), color=(42, 128, 200)).save(buf, format="PNG")
    return buf.getvalue()


@pytest.mark.asyncio
async def test_unauthenticated_expired_and_forged_tokens_return_401(
    session_factory: async_sessionmaker[AsyncSession],
) -> None:
    settings = Settings(
        _env_file=None,
        environment="test",
        auth_required=True,
        supabase_jwt_secret=TEST_JWT_SECRET,
    )
    app = create_app(
        settings=settings,
        session_factory=session_factory,
        storage_service=InMemoryPrivateStorage(),
    )

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # Health stays public
        health = await client.get("/api/v1/health")
        assert health.status_code == 200

        # Missing Authorization header -> 401
        for path in ("/api/v1/profile", "/api/v1/purchases", "/api/v1/receipts"):
            res = await client.get(path)
            assert res.status_code == 401
            assert res.json()["error"]["code"] == "unauthorized"

        # Expired token -> 401
        expired = _make_jwt(exp_offset_seconds=-60)
        res_exp = await client.get(
            "/api/v1/profile",
            headers={"Authorization": f"Bearer {expired}"},
        )
        assert res_exp.status_code == 401

        # Forged signature -> 401
        forged = _make_jwt(secret="wrong-secret-key-that-is-32-bytes-long")
        res_forged = await client.get(
            "/api/v1/profile",
            headers={"Authorization": f"Bearer {forged}"},
        )
        assert res_forged.status_code == 401


def test_docs_and_redoc_disabled_in_production(
    session_factory: async_sessionmaker[AsyncSession],
) -> None:
    settings = Settings(
        _env_file=None,
        environment="production",
        supabase_url="https://example.supabase.co",
        supabase_secret_key="secret-key",
    )
    app = create_app(
        settings=settings,
        session_factory=session_factory,
        storage_service=InMemoryPrivateStorage(),
    )
    assert app.docs_url is None
    assert app.redoc_url is None
    assert app.openapi_url is None


@pytest.mark.asyncio
async def test_two_users_isolated_profiles_and_files(
    session_factory: async_sessionmaker[AsyncSession],
) -> None:
    async with session_factory() as session:
        await seed_reference_data(session)

    settings = Settings(
        _env_file=None,
        environment="test",
        auth_required=True,
        supabase_jwt_secret=TEST_JWT_SECRET,
    )
    app = create_app(
        settings=settings,
        session_factory=session_factory,
        storage_service=InMemoryPrivateStorage(),
    )

    token_a = _make_jwt(email="alice@example.com", display_name="Alice")
    token_b = _make_jwt(email="bob@example.com", display_name="Bob")
    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        prof_a = (await client.get("/api/v1/profile", headers=headers_a)).json()
        prof_b = (await client.get("/api/v1/profile", headers=headers_b)).json()
        assert prof_a["id"] != prof_b["id"]
        assert prof_a["display_name"] == "Alice"
        assert prof_a["email"] == "alice@example.com"
        assert prof_b["display_name"] == "Bob"

        # Alice uploads a receipt image
        png = _tiny_png_bytes()
        up = await client.post(
            "/api/v1/receipts/upload",
            headers=headers_a,
            files={"file": ("alice_bon.png", png, "image/png")},
        )
        assert up.status_code == 201
        receipt_id = up.json()["id"]

        # Alice can download her receipt file
        alice_file = await client.get(f"/api/v1/receipts/{receipt_id}/file", headers=headers_a)
        assert alice_file.status_code == 200
        assert alice_file.content == png

        # Bob cannot access Alice's receipt file (404 scoped) and guest gets 401
        bob_file = await client.get(f"/api/v1/receipts/{receipt_id}/file", headers=headers_b)
        assert bob_file.status_code == 404
        guest_file = await client.get(f"/api/v1/receipts/{receipt_id}/file")
        assert guest_file.status_code == 401


@pytest.mark.asyncio
async def test_concurrent_first_requests_create_single_profile(
    session_factory: async_sessionmaker[AsyncSession],
) -> None:
    settings = Settings(
        _env_file=None,
        environment="test",
        auth_required=True,
        supabase_jwt_secret=TEST_JWT_SECRET,
    )
    app = create_app(
        settings=settings,
        session_factory=session_factory,
        storage_service=InMemoryPrivateStorage(),
    )

    sub = str(uuid.uuid4())
    token = _make_jwt(sub=sub, email="concurrent@example.com", display_name="Concurrent User")
    headers = {"Authorization": f"Bearer {token}"}

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        responses = await asyncio.gather(
            *[client.get("/api/v1/profile", headers=headers) for _ in range(5)]
        )
    assert all(r.status_code == 200 for r in responses)
    ids = {r.json()["id"] for r in responses}
    assert len(ids) == 1

    async with session_factory() as session:
        count = await session.scalar(select(func.count()).select_from(Profile))
        assert count == 1


@pytest.mark.asyncio
async def test_legacy_owner_email_binds_existing_profile_without_data_loss(
    session_factory: async_sessionmaker[AsyncSession],
) -> None:
    # Seed legacy single-user profile with an existing purchase
    legacy_profile = await bootstrap_local_profile(session_factory)
    async with session_factory() as session:
        session.add(
            Purchase(
                user_id=legacy_profile.id,
                title="Legacy Grocery Run",
                subtotal=Decimal("50.00"),
                discounts_total=Decimal("0.00"),
                tax_total=Decimal("0.00"),
                tax_included=True,
                container_deposit_total=Decimal("0.00"),
                rounding_adjustment=Decimal("0.00"),
                amount=Decimal("50.00"),
                currency="RON",
                purchase_date=datetime.now(UTC),
                source="manual",
            )
        )
        await session.commit()

    settings = Settings(
        _env_file=None,
        environment="test",
        auth_required=True,
        supabase_jwt_secret=TEST_JWT_SECRET,
        legacy_owner_email="owner@example.com",
    )
    app = create_app(
        settings=settings,
        session_factory=session_factory,
        storage_service=InMemoryPrivateStorage(),
    )

    owner_token = _make_jwt(email="owner@example.com", display_name="Nikita")
    other_token = _make_jwt(email="newuser@example.com", display_name="New User")

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # Owner logs in -> inherits legacy profile ID and all existing purchases
        owner_prof = (
            await client.get("/api/v1/profile", headers={"Authorization": f"Bearer {owner_token}"})
        ).json()
        assert owner_prof["id"] == str(legacy_profile.id)
        assert owner_prof["display_name"] == "Nikita"

        owner_purchases = (
            await client.get(
                "/api/v1/purchases", headers={"Authorization": f"Bearer {owner_token}"}
            )
        ).json()
        assert len(owner_purchases) == 1
        assert owner_purchases[0]["title"] == "Legacy Grocery Run"

        # New user logs in -> gets a fresh empty profile
        other_prof = (
            await client.get("/api/v1/profile", headers={"Authorization": f"Bearer {other_token}"})
        ).json()
        assert other_prof["id"] != str(legacy_profile.id)

        other_purchases = (
            await client.get(
                "/api/v1/purchases", headers={"Authorization": f"Bearer {other_token}"}
            )
        ).json()
        assert other_purchases == []
