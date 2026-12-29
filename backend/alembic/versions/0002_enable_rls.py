"""Enable Row Level Security (default-deny for PostgREST/Data API) on all tables.

Revision ID: 0002_enable_rls
Revises: 0001_initial_mvp_schema
Create Date: 2026-12-29
"""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op

revision: str = "0002_enable_rls"
down_revision: str | None = "0001_initial_mvp_schema"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

RLS_TABLES: tuple[str, ...] = (
    "profiles",
    "app_installation",
    "store_chains",
    "stores",
    "categories",
    "products",
    "product_aliases",
    "purchases",
    "purchase_items",
    "receipts",
    "budgets",
    "dashboard_insights",
    "shopping_lists",
    "shopping_list_items",
    "conversations",
    "messages",
    "agent_actions",
    "ai_usage_daily",
    "alembic_version",
)


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    for table in RLS_TABLES:
        op.execute(f'ALTER TABLE public."{table}" ENABLE ROW LEVEL SECURITY')


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    for table in reversed(RLS_TABLES):
        op.execute(f'ALTER TABLE public."{table}" DISABLE ROW LEVEL SECURITY')
