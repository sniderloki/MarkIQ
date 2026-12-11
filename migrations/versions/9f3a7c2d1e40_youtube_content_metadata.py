"""add YouTube metadata and channel

Revision ID: 9f3a7c2d1e40
Revises: 7c4e1a9b2d10
"""
from alembic import op
import sqlalchemy as sa

revision = "9f3a7c2d1e40"
down_revision = "7c4e1a9b2d10"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("content_items", sa.Column("youtube_metadata", sa.JSON(), nullable=True))
    channels = sa.table(
        "marketing_channels",
        sa.column("code", sa.String),
        sa.column("display_name", sa.String),
        sa.column("is_supported", sa.Boolean),
    )
    conn = op.get_bind()
    exists = conn.execute(
        sa.text("SELECT 1 FROM marketing_channels WHERE code = 'youtube' LIMIT 1")
    ).first()
    if not exists:
        op.bulk_insert(channels, [{
            "code": "youtube", "display_name": "YouTube", "is_supported": True
        }])


def downgrade():
    op.execute(sa.text("DELETE FROM marketing_channels WHERE code = 'youtube'"))
    op.drop_column("content_items", "youtube_metadata")
