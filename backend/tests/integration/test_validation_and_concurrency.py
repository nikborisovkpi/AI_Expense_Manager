"""Tests for R19 (422 validation), R14 (action approve), R15 (receipt confirm), R16 (statuses)."""

from __future__ import annotations

import asyncio
import os
import uuid
from pathlib import Path
from typing import Any

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import Settings
from app.db.base import Base
from app.db.seed import seed_reference_data
from app.main import create_app
from app.models.purchase import Purchase
from app.models.receipt import Receipt
from app.models.shopping_list import ShoppingList
from app.services.agent_action_service import create_pending_agent_action
from app.services.profile_service import bootstrap_local_profile
from app.services.storage_service import InMemoryPrivateStorage


def _valid_draft_payload(*, total: str = "20.00", item_total: str = "20.00") -> dict[str, Any]:
    return {
        "store_name": "Lidl Militari",
        "purchase_date": "2026-12-20T12:00:00Z",
        "currency": "RON",
        "subtotal": item_total,
        "discounts_total": "0.00",
        "tax_total": "0.00",
        "tax_included": True,
        "container_deposit_total": "0.00",
        "rounding_adjustment": "0.00",
        "total": total,
        "items": [
            {
                "raw_name": "Lapte 1L",
                "normalized_name": "Lapte 1L",
                "quantity": "2",
                "unit": "piece",
                "package_size": "1",
                "package_unit": "l",
                "unit_price": "10.00",
                "discount_amount": "0.00",
                "total_price": item_total,
            }
        ],
    }


@pytest.mark.asyncio
async def test_r19_invalid_inputs_return_422_instead_of_500(
    session_factory: async_sessionmaker[AsyncSession],
) -> None:
    await bootstrap_local_profile(session_factory)
    settings = Settings(_env_file=None, environment="test")
    app = create_app(
        settings=settings,
        session_factory=session_factory,
        storage_service=InMemoryPrivateStorage(),
    )

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # 1. Invalid timezone in profile -> 422
        bad_tz = await client.patch("/api/v1/profile", json={"timezone": "Mars/Olympus"})
        assert bad_tz.status_code == 422
        assert bad_tz.json()["error"]["code"] == "validation_error"

        # 2. JSON sent as text/plain -> 422 (no JSON serialization crash on bytes)
        bad_ct = await client.patch(
            "/api/v1/profile",
            content=b'{"display_name": "Test"}',
            headers={"Content-Type": "text/plain"},
        )
        assert bad_ct.status_code == 422
        assert bad_ct.json()["error"]["code"] == "validation_error"

        # 3. 20-digit amount -> 422
        huge_amt = await client.post(
            "/api/v1/purchases",
            json={
                "title": "Too Big",
                "subtotal": "99999999999999999999",
                "amount": "99999999999999999999",
                "currency": "RON",
                "purchase_date": "2026-12-20T12:00:00Z",
            },
        )
        assert huge_amt.status_code == 422
        assert huge_amt.json()["error"]["code"] == "validation_error"

        # 4. 1e400 (Infinity) amount -> 422
        inf_amt = await client.post(
            "/api/v1/purchases",
            content=b'{"title":"Inf","subtotal":1e400,"amount":1e400,"currency":"RON","purchase_date":"2026-12-20T12:00:00Z"}',
            headers={"Content-Type": "application/json"},
        )
        assert inf_amt.status_code == 422
        assert inf_amt.json()["error"]["code"] == "validation_error"


@pytest.mark.asyncio
async def test_r14_concurrent_agent_action_approve_creates_single_shopping_list(
    session_factory: async_sessionmaker[AsyncSession],
    tmp_path: Path,
) -> None:
    # SQLite :memory: shares one StaticPool connection across tasks; use a file DB so concurrent
    # requests have independent transactions (PostgreSQL already uses independent connections).
    test_db_url = os.getenv("TEST_DATABASE_URL", "sqlite+aiosqlite:///:memory:")
    local_engine = None
    active_factory = session_factory
    if test_db_url == "sqlite+aiosqlite:///:memory:":
        local_engine = create_async_engine(
            f"sqlite+aiosqlite:///{(tmp_path / 'r14.db').as_posix()}", future=True
        )
        async with local_engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        active_factory = async_sessionmaker(local_engine, expire_on_commit=False)

    try:
        profile = await bootstrap_local_profile(active_factory)
        async with active_factory() as session:
            action = await create_pending_agent_action(
                session,
                profile.id,
                conversation_id=None,
                action_type="create_shopping_list",
                raw_arguments={"name": "Weekend Groceries", "currency": "RON"},
            )
            await session.commit()
            action_id = action.id

        settings = Settings(_env_file=None, environment="test")
        app = create_app(
            settings=settings,
            session_factory=active_factory,
            storage_service=InMemoryPrivateStorage(),
        )

        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            r1, r2 = await asyncio.gather(
                client.post(
                    f"/api/v1/agent/actions/{action_id}/approve",
                    json={"idempotency_key": f"approve-{uuid.uuid4()}"},
                ),
                client.post(
                    f"/api/v1/agent/actions/{action_id}/approve",
                    json={"idempotency_key": f"approve-{uuid.uuid4()}"},
                ),
            )

        statuses = sorted([r1.status_code, r2.status_code])
        assert statuses == [200, 409]

        async with active_factory() as session:
            count = await session.scalar(select(func.count()).select_from(ShoppingList))
            assert count == 1
    finally:
        if local_engine is not None:
            await local_engine.dispose()


@pytest.mark.asyncio
async def test_r15_r16_receipt_confirm_concurrency_statuses_and_total_validation(
    session_factory: async_sessionmaker[AsyncSession],
) -> None:
    async with session_factory() as session:
        await seed_reference_data(session)
    profile = await bootstrap_local_profile(session_factory)

    async def _make_receipt(status: str, draft: dict[str, Any] | None = None) -> uuid.UUID:
        rec_id = uuid.uuid4()
        async with session_factory() as session:
            session.add(
                Receipt(
                    id=rec_id,
                    user_id=profile.id,
                    storage_path=f"{profile.id}/{rec_id}.png",
                    file_type="image/png",
                    file_size_bytes=100,
                    file_hash=uuid.uuid4().hex + uuid.uuid4().hex,
                    status=status,
                    editable_draft=draft,
                )
            )
            await session.commit()
        return rec_id

    settings = Settings(_env_file=None, environment="test")
    app = create_app(
        settings=settings,
        session_factory=session_factory,
        storage_service=InMemoryPrivateStorage(),
    )

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # R16: Disallowed statuses -> 409
        for disallowed in ("uploaded", "queued", "processing", "cancelled"):
            rid = await _make_receipt(disallowed, _valid_draft_payload())
            res = await client.post(
                f"/api/v1/receipts/{rid}/confirm",
                json={"idempotency_key": f"k-{disallowed}", "draft": _valid_draft_payload()},
            )
            assert res.status_code == 409, f"Expected 409 for status={disallowed}"

        # R16: Total mismatch -> 422
        rid_mismatch = await _make_receipt("needs_review", _valid_draft_payload(total="25.00"))
        res_mm = await client.post(
            f"/api/v1/receipts/{rid_mismatch}/confirm",
            json={
                "idempotency_key": "k-mismatch",
                "draft": _valid_draft_payload(total="25.00", item_total="20.00"),
            },
        )
        assert res_mm.status_code == 422
        assert res_mm.json()["error"]["code"] == "validation_error"

        # R16: Failed receipt manually filled with matching total -> 201
        rid_failed = await _make_receipt("failed", None)
        res_manual = await client.post(
            f"/api/v1/receipts/{rid_failed}/confirm",
            json={"idempotency_key": "k-manual", "draft": _valid_draft_payload()},
        )
        assert res_manual.status_code == 201

        # R15: Concurrent confirm with different keys -> exactly 1 purchase, no 500
        rid_race = await _make_receipt("extracted", _valid_draft_payload())
        c1, c2 = await asyncio.gather(
            client.post(
                f"/api/v1/receipts/{rid_race}/confirm",
                json={"idempotency_key": f"race-1-{uuid.uuid4()}", "draft": _valid_draft_payload()},
            ),
            client.post(
                f"/api/v1/receipts/{rid_race}/confirm",
                json={"idempotency_key": f"race-2-{uuid.uuid4()}", "draft": _valid_draft_payload()},
            ),
        )
        assert 500 not in (c1.status_code, c2.status_code)
        assert sorted([c1.status_code, c2.status_code]) == [201, 409]

    async with session_factory() as session:
        # 1 from manual failed receipt + 1 from concurrent race = 2 total purchases
        total_purchases = await session.scalar(select(func.count()).select_from(Purchase))
        assert total_purchases == 2
