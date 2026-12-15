"""Add workflow execution tracking while preserving historical agent runs."""
from alembic import op
import sqlalchemy as sa

revision = "a81c6d3f9e20"
down_revision = "9f3a7c2d1e40"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "workflow_executions",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("organization_id", sa.Integer(), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("campaign_id", sa.Integer(), sa.ForeignKey("campaigns.id", ondelete="SET NULL"), nullable=True),
        sa.Column("initiated_by_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("workflow_name", sa.String(80), nullable=False),
        sa.Column("status", sa.String(30), nullable=False, server_default="queued"),
        sa.Column("current_step", sa.String(80)),
        sa.Column("input_data", sa.JSON()), sa.Column("output_data", sa.JSON()),
        sa.Column("error_message", sa.Text()), sa.Column("started_at", sa.DateTime()), sa.Column("completed_at", sa.DateTime()),
        sa.Column("created_at", sa.DateTime(), server_default=sa.func.current_timestamp(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), server_default=sa.func.current_timestamp(), nullable=False),
    )
    op.create_index("ix_workflow_executions_organization_id", "workflow_executions", ["organization_id"])
    op.create_index("ix_workflow_executions_campaign_id", "workflow_executions", ["campaign_id"])


def downgrade():
    op.drop_index("ix_workflow_executions_campaign_id", table_name="workflow_executions")
    op.drop_index("ix_workflow_executions_organization_id", table_name="workflow_executions")
    op.drop_table("workflow_executions")
