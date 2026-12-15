"""workspace_brand_assets and tiktok channel

Revision ID: c3f5a9d21b70
Revises: b92d4e8f1c30
"""
from alembic import op
import sqlalchemy as sa

revision = "c3f5a9d21b70"
down_revision = "b92d4e8f1c30"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "workspace_assets",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("organization_id", sa.Integer(), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("uploaded_by_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("asset_type", sa.String(40), nullable=False, server_default="media"),
        sa.Column("filename", sa.String(255), nullable=False),
        sa.Column("storage_path", sa.String(1000), nullable=False),
        sa.Column("storage_backend", sa.String(30), nullable=False, server_default="local"),
        sa.Column("mime_type", sa.String(120), nullable=True),
        sa.Column("size_bytes", sa.Integer(), nullable=True),
        sa.Column("width", sa.Integer(), nullable=True),
        sa.Column("height", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(), server_default=sa.func.current_timestamp(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), server_default=sa.func.current_timestamp(), nullable=False),
    )
    op.create_index("ix_workspace_assets_organization_id", "workspace_assets", ["organization_id"])
    op.create_index("ix_workspace_asset_org_type", "workspace_assets", ["organization_id", "asset_type"])

    channels = sa.table("marketing_channels", sa.column("code", sa.String), sa.column("display_name", sa.String), sa.column("is_supported", sa.Boolean))
    conn = op.get_bind()
    existing = {r[0] for r in conn.execute(sa.text("SELECT code FROM marketing_channels"))}
    if "tiktok" not in existing:
        op.bulk_insert(channels, [{"code": "tiktok", "display_name": "TikTok", "is_supported": True}])


def downgrade():
    op.drop_index("ix_workspace_asset_org_type", table_name="workspace_assets")
    op.drop_index("ix_workspace_assets_organization_id", table_name="workspace_assets")
    op.drop_table("workspace_assets")
