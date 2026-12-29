"""Add auth_user_id and email columns to profiles for Supabase Auth multi-user support (R43).

Revision ID: 0003_profile_auth_user_id
Revises: 0002_enable_rls
Create Date: 2026-12-29
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0003_profile_auth_user_id"
down_revision: str | None = "0002_enable_rls"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("profiles") as batch_op:
        batch_op.add_column(sa.Column("auth_user_id", sa.Uuid(as_uuid=True), nullable=True))
        batch_op.add_column(sa.Column("email", sa.String(length=320), nullable=True))
        batch_op.create_unique_constraint("uq_profiles_auth_user_id", ["auth_user_id"])
        batch_op.create_index("ix_profiles_email", ["email"])


def downgrade() -> None:
    with op.batch_alter_table("profiles") as batch_op:
        batch_op.drop_index("ix_profiles_email")
        batch_op.drop_constraint("uq_profiles_auth_user_id", type_="unique")
        batch_op.drop_column("email")
        batch_op.drop_column("auth_user_id")
