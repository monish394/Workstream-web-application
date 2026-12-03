"""soft delete custom statuses created without a project

Revision ID: b2c3d4e5f6a7
Revises: a1b2c3d4e5f6
Create Date: 2026-10-29
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "b2c3d4e5f6a7"
down_revision: Union[str, Sequence[str], None] = "a1b2c3d4e5f6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    connection = op.get_bind()
    task_statuses = sa.table(
        "task_statuses",
        sa.column("slug", sa.String()),
        sa.column("project_id", sa.UUID()),
        sa.column("is_default", sa.Boolean()),
        sa.column("is_deleted", sa.Boolean()),
        sa.column("updated_at", sa.DateTime(timezone=True)),
    )
    tasks = sa.table(
        "tasks",
        sa.column("status_slug", sa.String()),
        sa.column("updated_at", sa.DateTime(timezone=True)),
    )

    custom_slugs = connection.execute(
        sa.select(task_statuses.c.slug).where(
            task_statuses.c.project_id.is_(None),
            task_statuses.c.is_default.is_(False),
            task_statuses.c.is_deleted.is_(False),
        )
    ).scalars().all()

    if custom_slugs:
        connection.execute(
            sa.update(tasks)
            .where(tasks.c.status_slug.in_(custom_slugs))
            .values(status_slug="todo", updated_at=sa.func.now())
        )

    connection.execute(
        sa.update(task_statuses)
        .where(
            task_statuses.c.project_id.is_(None),
            task_statuses.c.is_default.is_(False),
            task_statuses.c.is_deleted.is_(False),
        )
        .values(is_deleted=True, updated_at=sa.func.now())
    )


def downgrade() -> None:
    pass
