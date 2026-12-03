"""add project scope to task statuses

Revision ID: a1b2c3d4e5f6
Revises: 9d4e5f6a7b8c
Create Date: 2026-10-29
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "a1b2c3d4e5f6"
down_revision: Union[str, Sequence[str], None] = "9d4e5f6a7b8c"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "task_statuses",
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.create_index("ix_task_statuses_project_id", "task_statuses", ["project_id"])
    op.create_foreign_key(
        "fk_task_statuses_project_id_projects",
        "task_statuses",
        "projects",
        ["project_id"],
        ["id"],
        ondelete="CASCADE",
    )


def downgrade() -> None:
    op.drop_constraint(
        "fk_task_statuses_project_id_projects",
        "task_statuses",
        type_="foreignkey",
    )
    op.drop_index("ix_task_statuses_project_id", table_name="task_statuses")
    op.drop_column("task_statuses", "project_id")
