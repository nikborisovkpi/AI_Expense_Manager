"""Initial MVP schema for AI Expense Manager.

Revision ID: 0001_initial_mvp_schema
Revises: None
Create Date: 2026-11-15
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op
from app.db.base import JSONVariant

revision: str = "0001_initial_mvp_schema"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "profiles",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("display_name", sa.String(length=120), nullable=False),
        sa.Column("avatar_path", sa.String(length=500), nullable=True),
        sa.Column("avatar_mime_type", sa.String(length=64), nullable=True),
        sa.Column("preferred_currency", sa.String(length=3), nullable=False),
        sa.Column("locale", sa.String(length=16), nullable=False),
        sa.Column("timezone", sa.String(length=64), nullable=False),
        sa.Column("preferences", JSONVariant, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "preferred_currency IN ('RON', 'UAH', 'EUR', 'USD')",
            name="ck_profiles_preferred_currency_allowed",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_profiles"),
    )

    op.create_table(
        "store_chains",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("slug", sa.String(length=80), nullable=False),
        sa.Column("canonical_name", sa.String(length=160), nullable=False),
        sa.Column("normalized_name", sa.String(length=160), nullable=False),
        sa.Column("aliases", JSONVariant, nullable=False),
        sa.Column("country", sa.String(length=8), nullable=True),
        sa.Column("is_fallback", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_store_chains"),
        sa.UniqueConstraint("normalized_name", name="uq_store_chains_normalized_name"),
        sa.UniqueConstraint("slug", name="uq_store_chains_slug"),
    )

    op.create_table(
        "ai_usage_daily",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("usage_date", sa.Date(), nullable=False),
        sa.Column("request_count", sa.Integer(), nullable=False),
        sa.Column("total_tokens", sa.Integer(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["profiles.id"],
            name="fk_ai_usage_daily_user_id_profiles",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_ai_usage_daily"),
        sa.UniqueConstraint("user_id", "usage_date", name="uq_ai_usage_user_date"),
    )

    op.create_table(
        "app_installation",
        sa.Column("singleton_key", sa.Boolean(), nullable=False),
        sa.Column("active_profile_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("singleton_key = true", name="ck_app_installation_singleton_only_true"),
        sa.ForeignKeyConstraint(
            ["active_profile_id"],
            ["profiles.id"],
            name="fk_app_installation_active_profile_id_profiles",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("singleton_key", name="pk_app_installation"),
    )

    op.create_table(
        "categories",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("parent_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("is_system", sa.Boolean(), nullable=False),
        sa.Column("macro_group", sa.String(length=16), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("slug", sa.String(length=120), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("icon", sa.String(length=64), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "macro_group IN ('food', 'household')",
            name="ck_categories_macro_group_allowed",
        ),
        sa.CheckConstraint(
            "(is_system = true AND user_id IS NULL) OR (is_system = false AND user_id IS NOT NULL)",
            name="ck_categories_system_vs_user_ownership",
        ),
        sa.ForeignKeyConstraint(
            ["parent_id"],
            ["categories.id"],
            name="fk_categories_parent_id_categories",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["profiles.id"],
            name="fk_categories_user_id_profiles",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_categories"),
    )
    op.create_index("ix_categories_user_parent", "categories", ["user_id", "parent_id"])

    op.create_table(
        "conversations",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["profiles.id"],
            name="fk_conversations_user_id_profiles",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_conversations"),
    )
    op.create_index("ix_conversations_user_created", "conversations", ["user_id", "created_at"])

    op.create_table(
        "dashboard_insights",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("insight_type", sa.String(length=64), nullable=False),
        sa.Column("currency", sa.String(length=3), nullable=False),
        sa.Column("content", JSONVariant, nullable=False),
        sa.Column("source_purchase_ids", JSONVariant, nullable=False),
        sa.Column("generated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("data_version", sa.Integer(), nullable=False),
        sa.Column("is_refreshing", sa.Boolean(), nullable=False),
        sa.Column("last_purchase_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "status IN ('ready', 'stale', 'failed')",
            name="ck_dashboard_insights_insight_status_allowed",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["profiles.id"],
            name="fk_dashboard_insights_user_id_profiles",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_dashboard_insights"),
        sa.UniqueConstraint(
            "user_id",
            "insight_type",
            "currency",
            name="uq_dashboard_insights_user_type_currency",
        ),
    )
    op.create_index(
        "ix_dashboard_insights_user_currency",
        "dashboard_insights",
        ["user_id", "currency"],
    )

    op.create_table(
        "stores",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("store_chain_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("display_name", sa.String(length=200), nullable=False),
        sa.Column("branch_name", sa.String(length=200), nullable=True),
        sa.Column("address", sa.String(length=300), nullable=True),
        sa.Column("city", sa.String(length=120), nullable=True),
        sa.Column("country", sa.String(length=8), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["store_chain_id"],
            ["store_chains.id"],
            name="fk_stores_store_chain_id_store_chains",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["profiles.id"],
            name="fk_stores_user_id_profiles",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_stores"),
    )
    op.create_index("ix_stores_user_chain", "stores", ["user_id", "store_chain_id"])

    op.create_table(
        "agent_actions",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("conversation_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("action_type", sa.String(length=64), nullable=False),
        sa.Column("arguments", JSONVariant, nullable=False),
        sa.Column("arguments_hash", sa.String(length=64), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("idempotency_key", sa.String(length=128), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("executed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("result", JSONVariant, nullable=True),
        sa.Column("error", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "action_type IN ('create_budget', 'create_shopping_list', 'add_shopping_list_item')",
            name="ck_agent_actions_agent_action_type_allowed",
        ),
        sa.CheckConstraint(
            "status IN ('pending', 'approved', 'rejected', 'expired', 'executed', 'failed')",
            name="ck_agent_actions_agent_action_status_allowed",
        ),
        sa.ForeignKeyConstraint(
            ["conversation_id"],
            ["conversations.id"],
            name="fk_agent_actions_conversation_id_conversations",
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["profiles.id"],
            name="fk_agent_actions_user_id_profiles",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_agent_actions"),
        sa.UniqueConstraint("user_id", "idempotency_key", name="uq_agent_actions_user_idempotency"),
    )
    op.create_index(
        "ix_agent_actions_user_status_expires",
        "agent_actions",
        ["user_id", "status", "expires_at"],
    )

    op.create_table(
        "budgets",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=True),
        sa.Column("category_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("store_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("amount", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("currency", sa.String(length=3), nullable=False),
        sa.Column("period", sa.String(length=24), nullable=False),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("end_date", sa.Date(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("amount > 0", name="ck_budgets_budget_amount_positive"),
        sa.CheckConstraint(
            "currency IN ('RON', 'UAH', 'EUR', 'USD')",
            name="ck_budgets_budget_currency_allowed",
        ),
        sa.CheckConstraint(
            "period IN ('monthly', 'custom')",
            name="ck_budgets_budget_period_allowed",
        ),
        sa.ForeignKeyConstraint(
            ["category_id"],
            ["categories.id"],
            name="fk_budgets_category_id_categories",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["store_id"],
            ["stores.id"],
            name="fk_budgets_store_id_stores",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["profiles.id"],
            name="fk_budgets_user_id_profiles",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_budgets"),
    )
    op.create_index("ix_budgets_user_dates", "budgets", ["user_id", "start_date", "end_date"])

    op.create_table(
        "messages",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("conversation_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("role", sa.String(length=24), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("tool_calls", JSONVariant, nullable=True),
        sa.Column("tool_results", JSONVariant, nullable=True),
        sa.Column("model_name", sa.String(length=120), nullable=True),
        sa.Column("prompt_version", sa.String(length=32), nullable=True),
        sa.Column("input_tokens", sa.Integer(), nullable=True),
        sa.Column("output_tokens", sa.Integer(), nullable=True),
        sa.Column("estimated_cost", sa.Numeric(precision=12, scale=6), nullable=True),
        sa.Column("latency_ms", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "role IN ('user', 'assistant', 'system', 'tool')",
            name="ck_messages_message_role_allowed",
        ),
        sa.ForeignKeyConstraint(
            ["conversation_id"],
            ["conversations.id"],
            name="fk_messages_conversation_id_conversations",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_messages"),
    )
    op.create_index(
        "ix_messages_conversation_created",
        "messages",
        ["conversation_id", "created_at"],
    )

    op.create_table(
        "products",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("category_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("normalized_name", sa.String(length=255), nullable=False),
        sa.Column("brand", sa.String(length=120), nullable=True),
        sa.Column("product_type", sa.String(length=24), nullable=False),
        sa.Column("package_size", sa.Numeric(precision=12, scale=3), nullable=False),
        sa.Column("package_unit", sa.String(length=16), nullable=False),
        sa.Column("standard_unit", sa.String(length=16), nullable=False),
        sa.Column("standard_quantity", sa.Numeric(precision=12, scale=6), nullable=False),
        sa.Column("barcode", sa.String(length=64), nullable=True),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("package_size > 0", name="ck_products_package_size_positive"),
        sa.CheckConstraint(
            "package_unit IN ('piece', 'pack', 'pair', 'g', 'kg', 'ml', 'l')",
            name="ck_products_package_unit_allowed",
        ),
        sa.CheckConstraint(
            "product_type IN ('consumable', 'durable')",
            name="ck_products_product_type_allowed",
        ),
        sa.CheckConstraint("standard_quantity > 0", name="ck_products_standard_quantity_positive"),
        sa.CheckConstraint(
            "standard_unit IN ('piece', 'pack', 'pair', 'kg', 'l')",
            name="ck_products_standard_unit_allowed",
        ),
        sa.ForeignKeyConstraint(
            ["category_id"],
            ["categories.id"],
            name="fk_products_category_id_categories",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["profiles.id"],
            name="fk_products_user_id_profiles",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_products"),
    )
    op.create_index("ix_products_user_category", "products", ["user_id", "category_id"])

    op.create_table(
        "purchases",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("store_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("subtotal", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("discounts_total", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("tax_total", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("tax_included", sa.Boolean(), nullable=False),
        sa.Column("container_deposit_total", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("rounding_adjustment", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("amount", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("currency", sa.String(length=3), nullable=False),
        sa.Column("purchase_date", sa.DateTime(timezone=True), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("source", sa.String(length=16), nullable=False),
        sa.Column("idempotency_key", sa.String(length=128), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "currency IN ('RON', 'UAH', 'EUR', 'USD')",
            name="ck_purchases_purchase_currency_allowed",
        ),
        sa.CheckConstraint(
            "source IN ('manual', 'receipt')",
            name="ck_purchases_purchase_source_allowed",
        ),
        sa.ForeignKeyConstraint(
            ["store_id"],
            ["stores.id"],
            name="fk_purchases_store_id_stores",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["profiles.id"],
            name="fk_purchases_user_id_profiles",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_purchases"),
        sa.UniqueConstraint("user_id", "idempotency_key", name="uq_purchases_user_idempotency"),
    )
    op.create_index("ix_purchases_user_created_at", "purchases", ["user_id", "created_at"])
    op.create_index("ix_purchases_user_purchase_date", "purchases", ["user_id", "purchase_date"])

    op.create_table(
        "shopping_lists",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("store_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column("currency", sa.String(length=3), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "currency IN ('RON', 'UAH', 'EUR', 'USD')",
            name="ck_shopping_lists_shopping_list_currency_allowed",
        ),
        sa.CheckConstraint(
            "status IN ('active', 'completed', 'archived')",
            name="ck_shopping_lists_shopping_list_status_allowed",
        ),
        sa.ForeignKeyConstraint(
            ["store_id"],
            ["stores.id"],
            name="fk_shopping_lists_store_id_stores",
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["profiles.id"],
            name="fk_shopping_lists_user_id_profiles",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_shopping_lists"),
    )
    op.create_index("ix_shopping_lists_user_created", "shopping_lists", ["user_id", "created_at"])

    op.create_table(
        "product_aliases",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("store_chain_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("product_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("raw_name", sa.String(length=255), nullable=False),
        sa.Column("normalized_raw_name", sa.String(length=255), nullable=False),
        sa.Column("confirmation_status", sa.String(length=24), nullable=False),
        sa.Column("confirmed_by_user_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "confirmation_status IN ('suggested', 'user_confirmed', 'rejected')",
            name="ck_product_aliases_alias_confirmation_status_allowed",
        ),
        sa.ForeignKeyConstraint(
            ["product_id"],
            ["products.id"],
            name="fk_product_aliases_product_id_products",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["store_chain_id"],
            ["store_chains.id"],
            name="fk_product_aliases_store_chain_id_store_chains",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["profiles.id"],
            name="fk_product_aliases_user_id_profiles",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_product_aliases"),
        sa.UniqueConstraint(
            "user_id",
            "store_chain_id",
            "normalized_raw_name",
            name="uq_product_aliases_user_chain_raw",
        ),
    )
    op.create_index(
        "ix_product_aliases_lookup",
        "product_aliases",
        ["user_id", "store_chain_id", "normalized_raw_name"],
    )

    op.create_table(
        "purchase_items",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("purchase_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("product_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("raw_name", sa.String(length=255), nullable=False),
        sa.Column("quantity", sa.Numeric(precision=12, scale=3), nullable=False),
        sa.Column("unit", sa.String(length=16), nullable=False),
        sa.Column("unit_price", sa.Numeric(precision=12, scale=4), nullable=False),
        sa.Column("discount_amount", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("total_price", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("effective_total_price", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("category_id_snapshot", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("parent_category_id_snapshot", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("category_name_snapshot", sa.String(length=120), nullable=True),
        sa.Column("standard_unit_snapshot", sa.String(length=16), nullable=True),
        sa.Column("standard_quantity_snapshot", sa.Numeric(precision=12, scale=6), nullable=True),
        sa.Column("regular_standard_unit_price", sa.Numeric(precision=12, scale=4), nullable=True),
        sa.Column("paid_standard_unit_price", sa.Numeric(precision=12, scale=4), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "quantity > 0",
            name="ck_purchase_items_purchase_item_quantity_positive",
        ),
        sa.ForeignKeyConstraint(
            ["category_id_snapshot"],
            ["categories.id"],
            name="fk_purchase_items_category_id_snapshot_categories",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["parent_category_id_snapshot"],
            ["categories.id"],
            name="fk_purchase_items_parent_category_id_snapshot_categories",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["product_id"],
            ["products.id"],
            name="fk_purchase_items_product_id_products",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["purchase_id"],
            ["purchases.id"],
            name="fk_purchase_items_purchase_id_purchases",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_purchase_items"),
    )
    op.create_index("ix_purchase_items_product_id", "purchase_items", ["product_id"])
    op.create_index("ix_purchase_items_purchase_id", "purchase_items", ["purchase_id"])

    op.create_table(
        "receipts",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("purchase_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("storage_path", sa.String(length=500), nullable=False),
        sa.Column("original_filename", sa.String(length=255), nullable=True),
        sa.Column("file_type", sa.String(length=64), nullable=False),
        sa.Column("file_size_bytes", sa.Integer(), nullable=False),
        sa.Column("file_hash", sa.String(length=64), nullable=False),
        sa.Column("receipt_number", sa.String(length=120), nullable=True),
        sa.Column("store_cui", sa.String(length=64), nullable=True),
        sa.Column("receipt_fingerprint", sa.String(length=128), nullable=True),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("extracted_data", JSONVariant, nullable=True),
        sa.Column("raw_model_response", JSONVariant, nullable=True),
        sa.Column("model_name", sa.String(length=120), nullable=True),
        sa.Column("prompt_version", sa.String(length=32), nullable=True),
        sa.Column("editable_draft", JSONVariant, nullable=True),
        sa.Column("validation_warnings", JSONVariant, nullable=True),
        sa.Column("extraction_error", sa.Text(), nullable=True),
        sa.Column("processing_started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("processing_lease_expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("attempt_count", sa.Integer(), nullable=False),
        sa.Column("max_attempts", sa.Integer(), nullable=False),
        sa.Column("idempotency_key", sa.String(length=128), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "status IN ('uploaded', 'queued', 'processing', 'extracted', "
            "'needs_review', 'confirmed', 'failed', 'cancelled')",
            name="ck_receipts_receipt_status_allowed",
        ),
        sa.ForeignKeyConstraint(
            ["purchase_id"],
            ["purchases.id"],
            name="fk_receipts_purchase_id_purchases",
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["profiles.id"],
            name="fk_receipts_user_id_profiles",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_receipts"),
        sa.UniqueConstraint("purchase_id", name="uq_receipts_purchase_id"),
        sa.UniqueConstraint("user_id", "idempotency_key", name="uq_receipts_user_idempotency"),
    )
    op.create_index("ix_receipts_fingerprint", "receipts", ["receipt_fingerprint"])
    op.create_index("ix_receipts_user_file_hash", "receipts", ["user_id", "file_hash"])
    op.create_index("ix_receipts_user_status", "receipts", ["user_id", "status"])
    op.create_index(
        "uq_receipts_active_file_hash",
        "receipts",
        ["user_id", "file_hash"],
        unique=True,
        postgresql_where=sa.text("status NOT IN ('cancelled', 'failed')"),
        sqlite_where=sa.text("status NOT IN ('cancelled', 'failed')"),
    )

    op.create_table(
        "shopping_list_items",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("shopping_list_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("product_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("product_name", sa.String(length=255), nullable=False),
        sa.Column("quantity", sa.Numeric(precision=12, scale=3), nullable=False),
        sa.Column("unit", sa.String(length=16), nullable=False),
        sa.Column("estimated_price", sa.Numeric(precision=12, scale=2), nullable=True),
        sa.Column("is_purchased", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "quantity > 0",
            name="ck_shopping_list_items_shopping_list_item_qty_positive",
        ),
        sa.ForeignKeyConstraint(
            ["product_id"],
            ["products.id"],
            name="fk_shopping_list_items_product_id_products",
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["shopping_list_id"],
            ["shopping_lists.id"],
            name="fk_shopping_list_items_shopping_list_id_shopping_lists",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_shopping_list_items"),
    )
    op.create_index(
        "ix_shopping_list_items_list_id",
        "shopping_list_items",
        ["shopping_list_id"],
    )


def downgrade() -> None:
    op.drop_index("ix_shopping_list_items_list_id", table_name="shopping_list_items")
    op.drop_table("shopping_list_items")

    op.drop_index("uq_receipts_active_file_hash", table_name="receipts")
    op.drop_index("ix_receipts_user_status", table_name="receipts")
    op.drop_index("ix_receipts_user_file_hash", table_name="receipts")
    op.drop_index("ix_receipts_fingerprint", table_name="receipts")
    op.drop_table("receipts")

    op.drop_index("ix_purchase_items_purchase_id", table_name="purchase_items")
    op.drop_index("ix_purchase_items_product_id", table_name="purchase_items")
    op.drop_table("purchase_items")

    op.drop_index("ix_product_aliases_lookup", table_name="product_aliases")
    op.drop_table("product_aliases")

    op.drop_index("ix_shopping_lists_user_created", table_name="shopping_lists")
    op.drop_table("shopping_lists")

    op.drop_index("ix_purchases_user_purchase_date", table_name="purchases")
    op.drop_index("ix_purchases_user_created_at", table_name="purchases")
    op.drop_table("purchases")

    op.drop_index("ix_products_user_category", table_name="products")
    op.drop_table("products")

    op.drop_index("ix_messages_conversation_created", table_name="messages")
    op.drop_table("messages")

    op.drop_index("ix_budgets_user_dates", table_name="budgets")
    op.drop_table("budgets")

    op.drop_index("ix_agent_actions_user_status_expires", table_name="agent_actions")
    op.drop_table("agent_actions")

    op.drop_index("ix_stores_user_chain", table_name="stores")
    op.drop_table("stores")

    op.drop_index("ix_dashboard_insights_user_currency", table_name="dashboard_insights")
    op.drop_table("dashboard_insights")

    op.drop_index("ix_conversations_user_created", table_name="conversations")
    op.drop_table("conversations")

    op.drop_index("ix_categories_user_parent", table_name="categories")
    op.drop_table("categories")

    op.drop_table("app_installation")
    op.drop_table("ai_usage_daily")
    op.drop_table("store_chains")
    op.drop_table("profiles")
