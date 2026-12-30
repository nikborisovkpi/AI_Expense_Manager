"""Add next_retry_at column to receipts for non-blocking retry backoff (R17).

Revision ID: 0004_receipt_next_retry_at
Revises: 0003_profile_auth_user_id
Create Date: 2026-12-30
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0004_receipt_next_retry_at"
down_revision: str | None = "0003_profile_auth_user_id"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("receipts") as batch_op:
        batch_op.add_column(sa.Column("next_retry_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("receipts") as batch_op:
        batch_op.drop_column("next_retry_at")
