"""Expand business_profiles with detailed business, contact, positioning, and budget fields."""
from alembic import op
import sqlalchemy as sa

revision = "b92d4e8f1c30"
down_revision = "a81c6d3f9e20"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("business_profiles") as batch_op:
        batch_op.add_column(sa.Column("business_type", sa.String(80), nullable=True))
        batch_op.add_column(sa.Column("company_size", sa.String(50), nullable=True))
        batch_op.add_column(sa.Column("founded_year", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("contact_email", sa.String(255), nullable=True))
        batch_op.add_column(sa.Column("contact_phone", sa.String(50), nullable=True))
        batch_op.add_column(sa.Column("products_services", sa.Text(), nullable=True))
        batch_op.add_column(sa.Column("unique_selling_proposition", sa.Text(), nullable=True))
        batch_op.add_column(sa.Column("competitors", sa.JSON(), nullable=True))
        batch_op.add_column(sa.Column("preferred_channels", sa.JSON(), nullable=True))
        batch_op.add_column(sa.Column("monthly_marketing_budget", sa.Numeric(12, 2), nullable=True))
        batch_op.add_column(sa.Column("budget_currency", sa.String(3), nullable=False, server_default="INR"))
        batch_op.add_column(sa.Column("social_links", sa.JSON(), nullable=True))


def downgrade():
    with op.batch_alter_table("business_profiles") as batch_op:
        batch_op.drop_column("social_links")
        batch_op.drop_column("budget_currency")
        batch_op.drop_column("monthly_marketing_budget")
        batch_op.drop_column("preferred_channels")
        batch_op.drop_column("competitors")
        batch_op.drop_column("unique_selling_proposition")
        batch_op.drop_column("products_services")
        batch_op.drop_column("contact_phone")
        batch_op.drop_column("contact_email")
        batch_op.drop_column("founded_year")
        batch_op.drop_column("company_size")
        batch_op.drop_column("business_type")
