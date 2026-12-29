"""full platform schema expansion

Revision ID: 0002_full_platform_schema
Revises: 0001_initial
Create Date: 2026-12-29
"""
from alembic import op
import sqlalchemy as sa

revision = "0002_full_platform_schema"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def _existing_tables(inspector) -> set[str]:
    return set(inspector.get_table_names())


def _existing_columns(inspector, table_name: str) -> set[str]:
    return {col["name"] for col in inspector.get_columns(table_name)}


def _add_missing_columns(inspector, table_name: str, columns: list[sa.Column]) -> None:
    existing = _existing_columns(inspector, table_name)
    to_add = [c for c in columns if c.name not in existing]
    if not to_add:
        return
    with op.batch_alter_table(table_name) as batch_op:
        for col in to_add:
            batch_op.add_column(col)


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = _existing_tables(inspector)

    # 1. Expand existing tables safely (preserving existing data)
    if "users" in tables:
        _add_missing_columns(
            inspector,
            "users",
            [
                sa.Column("is_suspended", sa.Boolean(), nullable=False, server_default=sa.false()),
                sa.Column("suspended_reason", sa.Text(), nullable=True),
                sa.Column("email_verified", sa.Boolean(), nullable=False, server_default=sa.false()),
                sa.Column("email_verified_at", sa.DateTime(), nullable=True),
                sa.Column("deactivated_at", sa.DateTime(), nullable=True),
                sa.Column("deleted_at", sa.DateTime(), nullable=True),
                sa.Column("last_active_at", sa.DateTime(), nullable=True),
                sa.Column("terms_accepted_at", sa.DateTime(), nullable=True),
                sa.Column("privacy_accepted_at", sa.DateTime(), nullable=True),
            ],
        )

    if "profiles" in tables:
        _add_missing_columns(
            inspector,
            "profiles",
            [
                sa.Column("last_name", sa.String(80), nullable=True),
                sa.Column("avatar_url", sa.String(500), nullable=True),
                sa.Column("date_of_birth", sa.Date(), nullable=True),
                sa.Column("employment_status", sa.String(60), nullable=True),
                sa.Column("city", sa.String(80), nullable=False, server_default="Bengaluru"),
                sa.Column("preferred_neighbourhoods", sa.JSON(), nullable=True),
                sa.Column("budget_min", sa.Numeric(12, 2), nullable=True),
                sa.Column("move_in_date", sa.Date(), nullable=True),
                sa.Column("accommodation_type", sa.String(60), nullable=True),
                sa.Column("looking_for", sa.String(40), nullable=True, server_default="both"),
                sa.Column("furnishing_preference", sa.String(40), nullable=True),
                sa.Column("length_of_stay", sa.String(40), nullable=True),
                sa.Column("preferred_household_size", sa.Integer(), nullable=True),
                sa.Column("onboarding_step", sa.Integer(), nullable=False, server_default="0"),
                sa.Column("onboarding_completed", sa.Boolean(), nullable=False, server_default=sa.false()),
                sa.Column("is_demo", sa.Boolean(), nullable=False, server_default=sa.false()),
            ],
        )

    if "properties" in tables:
        _add_missing_columns(
            inspector,
            "properties",
            [
                sa.Column("property_type", sa.String(40), nullable=False, server_default="shared_apartment"),
                sa.Column("city", sa.String(80), nullable=False, server_default="Bengaluru"),
                sa.Column("general_address", sa.String(240), nullable=True),
                sa.Column("deposit", sa.Numeric(12, 2), nullable=True),
                sa.Column("maintenance", sa.Numeric(12, 2), nullable=True),
                sa.Column("currency", sa.String(10), nullable=False, server_default="INR"),
                sa.Column("available_rooms", sa.Integer(), nullable=False, server_default="1"),
                sa.Column("occupancy", sa.String(40), nullable=False, server_default="single"),
                sa.Column("furnishing", sa.String(40), nullable=False, server_default="semi_furnished"),
                sa.Column("availability_date", sa.Date(), nullable=True),
                sa.Column("amenities", sa.JSON(), nullable=True),
                sa.Column("house_rules", sa.JSON(), nullable=True),
                sa.Column("contact_preference", sa.String(40), nullable=False, server_default="in_app"),
                sa.Column("status", sa.String(20), nullable=False, server_default="published"),
            ],
        )

    if "connections" in tables:
        _add_missing_columns(
            inspector,
            "connections",
            [
                sa.Column("message", sa.Text(), nullable=True),
                sa.Column("responded_at", sa.DateTime(), nullable=True),
            ],
        )

    if "conversations" in tables:
        _add_missing_columns(
            inspector,
            "conversations",
            [
                sa.Column("last_message_at", sa.DateTime(), nullable=True),
            ],
        )

    if "messages" in tables:
        _add_missing_columns(
            inspector,
            "messages",
            [
                sa.Column("attachment_url", sa.String(500), nullable=True),
                sa.Column("attachment_name", sa.String(200), nullable=True),
            ],
        )

    if "households" in tables:
        _add_missing_columns(
            inspector,
            "households",
            [
                sa.Column("description", sa.Text(), nullable=True),
                sa.Column("photo_url", sa.String(500), nullable=True),
                sa.Column("currency", sa.String(10), nullable=False, server_default="INR"),
                sa.Column("default_split_type", sa.String(20), nullable=False, server_default="equal"),
                sa.Column("is_archived", sa.Boolean(), nullable=False, server_default=sa.false()),
                sa.Column("archived_at", sa.DateTime(), nullable=True),
            ],
        )

    if "expenses" in tables:
        _add_missing_columns(
            inspector,
            "expenses",
            [
                sa.Column("currency", sa.String(10), nullable=False, server_default="INR"),
                sa.Column("category", sa.String(40), nullable=False, server_default="other"),
                sa.Column("split_type", sa.String(20), nullable=False, server_default="equal"),
                sa.Column("expense_date", sa.Date(), nullable=True),
                sa.Column("notes", sa.Text(), nullable=True),
                sa.Column("receipt_key", sa.String(300), nullable=True),
                sa.Column("bill_id", sa.String(36), nullable=True),
                sa.Column("is_reversed", sa.Boolean(), nullable=False, server_default=sa.false()),
            ],
        )

    if "audit_logs" in tables:
        _add_missing_columns(
            inspector,
            "audit_logs",
            [
                sa.Column("target_type", sa.String(40), nullable=True),
                sa.Column("target_id", sa.String(36), nullable=True),
                sa.Column("ip_address", sa.String(64), nullable=True),
            ],
        )

    # 2. Create new tables explicitly via Alembic DDL if not already present
    if "user_settings" not in tables:
        op.create_table(
            "user_settings",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False),
            sa.Column("profile_visibility", sa.String(20), nullable=False, server_default="public"),
            sa.Column("discovery_visible", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("show_online_status", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("show_last_active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("show_age", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("show_contact_info", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("notify_connections", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("notify_messages", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("notify_households", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("notify_expenses", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("notify_chores", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("notify_bills", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("notify_email", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("theme", sa.String(20), nullable=False, server_default="system"),
            sa.Column("currency", sa.String(10), nullable=False, server_default="INR"),
            sa.Column("timezone", sa.String(60), nullable=False, server_default="Asia/Kolkata"),
            sa.Column("date_format", sa.String(20), nullable=False, server_default="DD/MM/YYYY"),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
        )

    if "auth_sessions" not in tables:
        op.create_table(
            "auth_sessions",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("family_id", sa.String(36), nullable=False),
            sa.Column("refresh_token_hash", sa.String(128), unique=True, nullable=False),
            sa.Column("csrf_token", sa.String(128), nullable=False),
            sa.Column("user_agent", sa.String(300), nullable=True),
            sa.Column("ip_address", sa.String(64), nullable=True),
            sa.Column("remember_me", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("expires_at", sa.DateTime(), nullable=False),
            sa.Column("last_used_at", sa.DateTime(), nullable=False),
            sa.Column("revoked_at", sa.DateTime(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
        )

    if "email_verification_tokens" not in tables:
        op.create_table(
            "email_verification_tokens",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("token_hash", sa.String(128), unique=True, nullable=False),
            sa.Column("expires_at", sa.DateTime(), nullable=False),
            sa.Column("used_at", sa.DateTime(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
        )

    if "password_reset_tokens" not in tables:
        op.create_table(
            "password_reset_tokens",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("token_hash", sa.String(128), unique=True, nullable=False),
            sa.Column("expires_at", sa.DateTime(), nullable=False),
            sa.Column("used_at", sa.DateTime(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
        )

    if "property_images" not in tables:
        op.create_table(
            "property_images",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("property_id", sa.String(36), sa.ForeignKey("properties.id", ondelete="CASCADE"), nullable=False),
            sa.Column("url", sa.String(500), nullable=False),
            sa.Column("storage_key", sa.String(300), nullable=True),
            sa.Column("caption", sa.String(200), nullable=True),
            sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("created_at", sa.DateTime(), nullable=False),
        )

    if "property_inquiries" not in tables:
        op.create_table(
            "property_inquiries",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("property_id", sa.String(36), sa.ForeignKey("properties.id", ondelete="CASCADE"), nullable=False),
            sa.Column("sender_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("message", sa.Text(), nullable=False),
            sa.Column("status", sa.String(20), nullable=False, server_default="sent"),
            sa.Column("created_at", sa.DateTime(), nullable=False),
        )

    if "saved_properties" not in tables:
        op.create_table(
            "saved_properties",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("property_id", sa.String(36), sa.ForeignKey("properties.id", ondelete="CASCADE"), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.UniqueConstraint("user_id", "property_id", name="uq_saved_property"),
        )

    if "recently_viewed_properties" not in tables:
        op.create_table(
            "recently_viewed_properties",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("property_id", sa.String(36), sa.ForeignKey("properties.id", ondelete="CASCADE"), nullable=False),
            sa.Column("viewed_at", sa.DateTime(), nullable=False),
            sa.UniqueConstraint("user_id", "property_id", name="uq_recent_property"),
        )

    if "saved_profiles" not in tables:
        op.create_table(
            "saved_profiles",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("target_user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.UniqueConstraint("user_id", "target_user_id", name="uq_saved_profile"),
        )

    if "conversation_participants" not in tables:
        op.create_table(
            "conversation_participants",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("conversation_id", sa.String(36), sa.ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("last_read_at", sa.DateTime(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.UniqueConstraint("conversation_id", "user_id", name="uq_conversation_participant"),
        )

    if "household_members" not in tables:
        op.create_table(
            "household_members",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("household_id", sa.String(36), sa.ForeignKey("households.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("role", sa.String(20), nullable=False, server_default="member"),
            sa.Column("joined_at", sa.DateTime(), nullable=False),
            sa.Column("left_at", sa.DateTime(), nullable=True),
            sa.UniqueConstraint("household_id", "user_id", name="uq_household_member"),
        )

    if "household_invitations" not in tables:
        op.create_table(
            "household_invitations",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("household_id", sa.String(36), sa.ForeignKey("households.id", ondelete="CASCADE"), nullable=False),
            sa.Column("invited_by", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("invited_email", sa.String(255), nullable=True),
            sa.Column("token_hash", sa.String(128), unique=True, nullable=False),
            sa.Column("invite_code", sa.String(32), unique=True, nullable=False),
            sa.Column("role", sa.String(20), nullable=False, server_default="member"),
            sa.Column("status", sa.String(20), nullable=False, server_default="pending"),
            sa.Column("expires_at", sa.DateTime(), nullable=False),
            sa.Column("accepted_by", sa.String(36), nullable=True),
            sa.Column("accepted_at", sa.DateTime(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
        )

    if "expense_splits" not in tables:
        op.create_table(
            "expense_splits",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("expense_id", sa.String(36), sa.ForeignKey("expenses.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("amount", sa.Numeric(12, 2), nullable=False),
            sa.Column("percentage", sa.Numeric(6, 2), nullable=True),
            sa.Column("shares", sa.Numeric(10, 2), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.UniqueConstraint("expense_id", "user_id", name="uq_expense_split_user"),
        )

    if "settlements" not in tables:
        op.create_table(
            "settlements",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("household_id", sa.String(36), sa.ForeignKey("households.id", ondelete="CASCADE"), nullable=False),
            sa.Column("payer_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("payee_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("amount", sa.Numeric(12, 2), nullable=False),
            sa.Column("currency", sa.String(10), nullable=False, server_default="INR"),
            sa.Column("notes", sa.Text(), nullable=True),
            sa.Column("settled_at", sa.DateTime(), nullable=False),
            sa.Column("recorded_by", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
        )

    if "recurring_tasks" not in tables:
        op.create_table(
            "recurring_tasks",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("household_id", sa.String(36), sa.ForeignKey("households.id", ondelete="CASCADE"), nullable=False),
            sa.Column("title", sa.String(140), nullable=False),
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("assigned_to", sa.String(36), sa.ForeignKey("users.id"), nullable=True),
            sa.Column("priority", sa.String(20), nullable=False, server_default="medium"),
            sa.Column("recurrence", sa.String(20), nullable=False, server_default="weekly"),
            sa.Column("next_due_date", sa.Date(), nullable=False),
            sa.Column("last_generated_date", sa.Date(), nullable=True),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("created_by", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
        )

    if "chores" not in tables:
        op.create_table(
            "chores",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("household_id", sa.String(36), sa.ForeignKey("households.id", ondelete="CASCADE"), nullable=False),
            sa.Column("recurring_task_id", sa.String(36), sa.ForeignKey("recurring_tasks.id", ondelete="SET NULL"), nullable=True),
            sa.Column("title", sa.String(140), nullable=False),
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("assigned_to", sa.String(36), sa.ForeignKey("users.id"), nullable=True),
            sa.Column("due_date", sa.Date(), nullable=True),
            sa.Column("priority", sa.String(20), nullable=False, server_default="medium"),
            sa.Column("status", sa.String(20), nullable=False, server_default="pending"),
            sa.Column("recurrence", sa.String(20), nullable=True),
            sa.Column("occurrence_key", sa.String(64), nullable=True),
            sa.Column("completed_at", sa.DateTime(), nullable=True),
            sa.Column("completed_by", sa.String(36), sa.ForeignKey("users.id"), nullable=True),
            sa.Column("created_by", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
            sa.UniqueConstraint("recurring_task_id", "occurrence_key", name="uq_chore_occurrence"),
        )

    if "bills" not in tables:
        op.create_table(
            "bills",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("household_id", sa.String(36), sa.ForeignKey("households.id", ondelete="CASCADE"), nullable=False),
            sa.Column("title", sa.String(140), nullable=False),
            sa.Column("category", sa.String(40), nullable=False, server_default="other"),
            sa.Column("amount", sa.Numeric(12, 2), nullable=False),
            sa.Column("currency", sa.String(10), nullable=False, server_default="INR"),
            sa.Column("due_date", sa.Date(), nullable=False),
            sa.Column("recurrence", sa.String(20), nullable=False, server_default="monthly"),
            sa.Column("responsible_user_id", sa.String(36), sa.ForeignKey("users.id"), nullable=True),
            sa.Column("status", sa.String(20), nullable=False, server_default="upcoming"),
            sa.Column("paid_at", sa.DateTime(), nullable=True),
            sa.Column("linked_expense_id", sa.String(36), nullable=True),
            sa.Column("notes", sa.Text(), nullable=True),
            sa.Column("created_by", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
        )

    if "shopping_lists" not in tables:
        op.create_table(
            "shopping_lists",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("household_id", sa.String(36), sa.ForeignKey("households.id", ondelete="CASCADE"), nullable=False),
            sa.Column("name", sa.String(120), nullable=False, server_default="Shared Shopping List"),
            sa.Column("created_by", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
        )

    if "shopping_list_items" not in tables:
        op.create_table(
            "shopping_list_items",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("shopping_list_id", sa.String(36), sa.ForeignKey("shopping_lists.id", ondelete="CASCADE"), nullable=False),
            sa.Column("name", sa.String(160), nullable=False),
            sa.Column("quantity", sa.String(60), nullable=True),
            sa.Column("assigned_to", sa.String(36), sa.ForeignKey("users.id"), nullable=True),
            sa.Column("is_purchased", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("purchased_by", sa.String(36), sa.ForeignKey("users.id"), nullable=True),
            sa.Column("purchased_at", sa.DateTime(), nullable=True),
            sa.Column("created_by", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
        )

    if "announcements" not in tables:
        op.create_table(
            "announcements",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("household_id", sa.String(36), sa.ForeignKey("households.id", ondelete="CASCADE"), nullable=False),
            sa.Column("author_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("title", sa.String(160), nullable=False),
            sa.Column("body", sa.Text(), nullable=False),
            sa.Column("is_pinned", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("is_note", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
        )

    if "notifications" not in tables:
        op.create_table(
            "notifications",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("type", sa.String(40), nullable=False),
            sa.Column("title", sa.String(180), nullable=False),
            sa.Column("body", sa.Text(), nullable=False),
            sa.Column("link", sa.String(300), nullable=True),
            sa.Column("is_read", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("read_at", sa.DateTime(), nullable=True),
            sa.Column("metadata", sa.JSON(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
        )

    if "blocked_users" not in tables:
        op.create_table(
            "blocked_users",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("blocker_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("blocked_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("reason", sa.String(240), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.UniqueConstraint("blocker_id", "blocked_id", name="uq_blocked_pair"),
        )

    if "reports" not in tables:
        op.create_table(
            "reports",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("reporter_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("target_type", sa.String(30), nullable=False),
            sa.Column("target_id", sa.String(36), nullable=False),
            sa.Column("category", sa.String(50), nullable=False),
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("status", sa.String(20), nullable=False, server_default="open"),
            sa.Column("resolution_notes", sa.Text(), nullable=True),
            sa.Column("reviewed_by", sa.String(36), sa.ForeignKey("users.id"), nullable=True),
            sa.Column("reviewed_at", sa.DateTime(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
        )

    if "contact_messages" not in tables:
        op.create_table(
            "contact_messages",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("name", sa.String(120), nullable=False),
            sa.Column("email", sa.String(255), nullable=False),
            sa.Column("subject", sa.String(180), nullable=False),
            sa.Column("message", sa.Text(), nullable=False),
            sa.Column("user_id", sa.String(36), nullable=True),
            sa.Column("status", sa.String(20), nullable=False, server_default="received"),
            sa.Column("created_at", sa.DateTime(), nullable=False),
        )


def downgrade() -> None:
    for table in [
        "contact_messages",
        "reports",
        "blocked_users",
        "notifications",
        "announcements",
        "shopping_list_items",
        "shopping_lists",
        "bills",
        "chores",
        "recurring_tasks",
        "settlements",
        "expense_splits",
        "household_invitations",
        "household_members",
        "conversation_participants",
        "saved_profiles",
        "recently_viewed_properties",
        "saved_properties",
        "property_inquiries",
        "property_images",
        "password_reset_tokens",
        "email_verification_tokens",
        "auth_sessions",
        "user_settings",
    ]:
        op.drop_table(table)
