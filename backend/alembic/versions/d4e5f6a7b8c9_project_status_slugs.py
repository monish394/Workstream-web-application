"""allow project-specific task status slugs

Revision ID: d4e5f6a7b8c9
Revises: c3d4e5f6a7b8
Create Date: 2026-10-29
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "d4e5f6a7b8c9"
down_revision: Union[str, Sequence[str], None] = "c3d4e5f6a7b8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_constraint("tasks_status_slug_fkey", "tasks", type_="foreignkey")

    bind = op.get_bind()
    status = sa.table(
        "task_statuses",
        sa.column("id", sa.UUID()),
        sa.column("slug", sa.String()),
        sa.column("project_id", sa.UUID()),
        sa.column("is_default", sa.Boolean()),
    )
    task = sa.table(
        "tasks",
        sa.column("project_id", sa.UUID()),
        sa.column("status_slug", sa.String()),
    )

    rows = bind.execute(
        sa.select(status.c.id, status.c.slug, status.c.project_id).where(
            status.c.project_id.is_not(None),
            status.c.is_default.is_(False),
        )
    ).all()
    for status_id, old_slug, project_id in rows:
        suffix = f"-{project_id.hex[:8]}"
        if old_slug.endswith(suffix):
            continue
        scoped_slug = f"{old_slug[:41].rstrip('-')}{suffix}"
        bind.execute(sa.update(task).where(
            task.c.project_id == project_id,
            task.c.status_slug == old_slug,
        ).values(status_slug=scoped_slug))
        bind.execute(sa.update(status).where(status.c.id == status_id).values(slug=scoped_slug))

    indexes = {index["name"] for index in sa.inspect(bind).get_indexes("task_statuses") if index.get("name")}
    if "ix_task_statuses_slug" not in indexes:
        op.create_index("ix_task_statuses_slug", "task_statuses", ["slug"], unique=True)

    op.create_foreign_key(
        "tasks_status_slug_fkey",
        "tasks",
        "task_statuses",
        ["status_slug"],
        ["slug"],
        ondelete="RESTRICT",
    )


def downgrade() -> None:
    op.drop_constraint("tasks_status_slug_fkey", "tasks", type_="foreignkey")
    op.create_foreign_key(
        "tasks_status_slug_fkey",
        "tasks",
        "task_statuses",
        ["status_slug"],
        ["slug"],
        ondelete="RESTRICT",
    )
