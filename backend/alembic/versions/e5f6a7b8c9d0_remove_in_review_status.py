"""remove in-review custom status

Revision ID: e5f6a7b8c9d0
Revises: d4e5f6a7b8c9
Create Date: 2026-10-29
"""
from typing import Sequence, Union
import sqlalchemy as sa
from alembic import op

revision: str = "e5f6a7b8c9d0"
down_revision: Union[str, Sequence[str], None] = "d4e5f6a7b8c9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    statuses = sa.table(
        "task_statuses",
        sa.column("id", sa.UUID()),
        sa.column("slug", sa.String()),
        sa.column("label", sa.String()),
        sa.column("project_id", sa.UUID()),
        sa.column("is_default", sa.Boolean()),
        sa.column("is_deleted", sa.Boolean()),
    )
    tasks = sa.table(
        "tasks",
        sa.column("project_id", sa.UUID()),
        sa.column("status_slug", sa.String()),
    )

    rows = bind.execute(
        sa.select(statuses.c.id, statuses.c.slug, statuses.c.label, statuses.c.project_id).where(
            statuses.c.is_deleted.is_(False),
            statuses.c.is_default.is_(False),
        )
    ).all()

    for status_id, slug, label, project_id in rows:
        public_slug = slug[:-9] if len(slug) >= 9 and slug[-9] == "-" else slug
        if public_slug != "in-review" and (label or "").strip().lower() != "in review":
            continue
        bind.execute(
            sa.update(tasks)
            .where(tasks.c.project_id == project_id, tasks.c.status_slug == slug)
            .values(status_slug="todo")
        )
        project_status_orders = sa.table(
            "project_status_orders",
            sa.column("status_id", sa.UUID()),
        )
        bind.execute(
            sa.delete(project_status_orders).where(project_status_orders.c.status_id == status_id)
        )
        bind.execute(
            sa.update(statuses).where(statuses.c.id == status_id).values(is_deleted=True)
        )


def downgrade() -> None:
    pass
