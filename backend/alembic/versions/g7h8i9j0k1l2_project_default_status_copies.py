"""create project-specific copies of default task statuses

Revision ID: g7h8i9j0k1l2
Revises: f6a7b8c9d0e1
Create Date: 2026-10-30
"""
from datetime import datetime, timezone
from typing import Sequence, Union
from uuid import uuid4

import sqlalchemy as sa
from alembic import op

revision: str = "g7h8i9j0k1l2"
down_revision: Union[str, Sequence[str], None] = "f6a7b8c9d0e1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


DEFAULT_STATUSES = [
    ("todo", "To Do", "#6366f1", 1),
    ("in-progress", "In Progress", "#3b82f6", 2),
    ("completed", "Completed", "#10b981", 3),
]


def upgrade() -> None:
    bind = op.get_bind()
    now = datetime.now(timezone.utc)
    projects = sa.table("projects", sa.column("id", sa.UUID()))
    statuses = sa.table(
        "task_statuses",
        sa.column("id", sa.UUID()),
        sa.column("project_id", sa.UUID()),
        sa.column("slug", sa.String()),
        sa.column("label", sa.String()),
        sa.column("color", sa.String()),
        sa.column("is_default", sa.Boolean()),
        sa.column("order_num", sa.Integer()),
        sa.column("is_deleted", sa.Boolean()),
        sa.column("created_at", sa.DateTime(timezone=True)),
        sa.column("updated_at", sa.DateTime(timezone=True)),
    )
    tasks = sa.table(
        "tasks",
        sa.column("project_id", sa.UUID()),
        sa.column("status_slug", sa.String()),
        sa.column("updated_at", sa.DateTime(timezone=True)),
    )
    orders = sa.table(
        "project_status_orders",
        sa.column("id", sa.UUID()),
        sa.column("project_id", sa.UUID()),
        sa.column("status_id", sa.UUID()),
        sa.column("order_num", sa.Integer()),
    )

    for project_id in bind.execute(sa.select(projects.c.id)).scalars():
        suffix = f"-{project_id.hex[:8]}"
        bind.execute(
            sa.delete(orders).where(orders.c.project_id == project_id)
        )
        existing_status_rows = bind.execute(
            sa.select(statuses.c.id, statuses.c.slug).where(
                statuses.c.project_id == project_id,
                statuses.c.is_deleted.is_(False),
            )
        ).all()
        existing_rows = [row.slug for row in existing_status_rows]

        for public_slug, label, color, order_num in DEFAULT_STATUSES:
            scoped_slug = f"{public_slug}{suffix}"
            matching = next(
                (
                    slug for slug in existing_rows
                    if slug == public_slug
                    or (slug.endswith(suffix) and slug[:-len(suffix)] == public_slug)
                ),
                None,
            )
            if matching == scoped_slug:
                status_id_row = bind.execute(
                    sa.select(statuses.c.id).where(statuses.c.project_id == project_id, statuses.c.slug == scoped_slug)
                ).first()
                status_id = status_id_row[0] if status_id_row else None
            elif matching:
                status_id_row = bind.execute(
                    sa.select(statuses.c.id).where(statuses.c.project_id == project_id, statuses.c.slug == matching)
                ).first()
                status_id = status_id_row[0] if status_id_row else None
                bind.execute(
                    sa.update(tasks).where(
                        tasks.c.project_id == project_id,
                        tasks.c.status_slug == matching,
                    ).values(status_slug=scoped_slug, updated_at=sa.func.now())
                )
                bind.execute(
                    sa.update(statuses).where(statuses.c.id == status_id).values(
                        slug=scoped_slug,
                        label=label,
                        color=color,
                        is_default=True,
                        order_num=order_num,
                        updated_at=sa.func.now(),
                    )
                )
            else:
                status_id = uuid4()
                bind.execute(statuses.insert().values(
                    id=status_id,
                    project_id=project_id,
                    slug=scoped_slug,
                    label=label,
                    color=color,
                    is_default=True,
                    order_num=order_num,
                    is_deleted=False,
                    created_at=now,
                    updated_at=now,
                ))
                bind.execute(
                    sa.update(tasks).where(
                        tasks.c.project_id == project_id,
                        tasks.c.status_slug == public_slug,
                    ).values(status_slug=scoped_slug, updated_at=sa.func.now())
                )

            bind.execute(
                sa.delete(orders).where(
                    orders.c.project_id == project_id,
                    orders.c.status_id == status_id,
                )
            )
            bind.execute(orders.insert().values(
                id=uuid4(),
                project_id=project_id,
                status_id=status_id,
                order_num=order_num,
            ))

        default_status_ids = set()
        for public_slug, _label, _color, _order_num in DEFAULT_STATUSES:
            scoped_slug = f"{public_slug}{suffix}"
            status_row = bind.execute(
                sa.select(statuses.c.id).where(
                    statuses.c.project_id == project_id,
                    sa.or_(statuses.c.slug == scoped_slug, statuses.c.slug == public_slug),
                )
            ).first()
            if status_row:
                default_status_ids.add(status_row[0])

        next_order = 4
        for status_id, status_slug in existing_status_rows:
            if status_id in default_status_ids:
                continue
            public_slug = status_slug[:-len(suffix)] if status_slug.endswith(suffix) else status_slug
            if public_slug in {slug for slug, _label, _color, _order_num in DEFAULT_STATUSES}:
                continue
            bind.execute(orders.insert().values(
                id=uuid4(),
                project_id=project_id,
                status_id=status_id,
                order_num=next_order,
            ))
            next_order += 1


def downgrade() -> None:
    pass
