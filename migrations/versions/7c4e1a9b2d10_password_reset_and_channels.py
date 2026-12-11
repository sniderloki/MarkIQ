"""password reset tokens and default marketing channels

Revision ID: 7c4e1a9b2d10
Revises: 2b01c5ce9375
"""
from alembic import op
import sqlalchemy as sa

revision = "7c4e1a9b2d10"
down_revision = "2b01c5ce9375"
branch_labels = None
depends_on = None

CHANNELS = [
    ("instagram", "Instagram"), ("facebook", "Facebook"), ("linkedin", "LinkedIn"),
    ("x", "X (Twitter)"), ("email", "Email"), ("google_ads", "Google Ads"), ("blog", "Blog"),
]


def upgrade():
    op.create_table(
        "password_reset_tokens",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("token_hash", sa.String(64), nullable=False, unique=True),
        sa.Column("expires_at", sa.DateTime(), nullable=False),
        sa.Column("used_at", sa.DateTime()),
        sa.Column("created_at", sa.DateTime(), server_default=sa.func.current_timestamp(), nullable=False),
    )
    op.create_index("ix_password_reset_tokens_user_id", "password_reset_tokens", ["user_id"])
    channels = sa.table("marketing_channels", sa.column("code", sa.String), sa.column("display_name", sa.String), sa.column("is_supported", sa.Boolean))
    conn = op.get_bind()
    existing = {r[0] for r in conn.execute(sa.text("SELECT code FROM marketing_channels"))}
    rows = [{"code": c, "display_name": n, "is_supported": True} for c, n in CHANNELS if c not in existing]
    if rows:
        op.bulk_insert(channels, rows)


def downgrade():
    op.drop_index("ix_password_reset_tokens_user_id", table_name="password_reset_tokens")
    op.drop_table("password_reset_tokens")
