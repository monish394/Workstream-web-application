"""add project-specific status ordering

Revision ID: c3d4e5f6a7b8
Revises: b2c3d4e5f6a7
Create Date: 2026-10-29
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "c3d4e5f6a7b8"
down_revision: Union[str, Sequence[str], None] = "b2c3d4e5f6a7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if inspector.has_table("project_status_orders"):
        return

    op.create_table(
        "project_status_orders",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("status_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("order_num", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["status_id"], ["task_statuses.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("project_id", "status_id", name="uq_project_status_order"),
        sa.UniqueConstraint("project_id", "order_num", name="uq_project_status_position"),
    )
    op.create_index("ix_project_status_orders_project_id", "project_status_orders", ["project_id"])
    op.create_index("ix_project_status_orders_status_id", "project_status_orders", ["status_id"])
    op.create_index("idx_project_status_orders_project_order", "project_status_orders", ["project_id", "order_num"])


def downgrade() -> None:
    bind = op.get_bind()
    if not sa.inspect(bind).has_table("project_status_orders"):
        return
    op.drop_index("idx_project_status_orders_project_order", table_name="project_status_orders")
    op.drop_index("ix_project_status_orders_status_id", table_name="project_status_orders")
    op.drop_index("ix_project_status_orders_project_id", table_name="project_status_orders")
    op.drop_table("project_status_orders")
