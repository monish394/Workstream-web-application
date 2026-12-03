from typing import Optional, List, Union
from uuid import UUID
from datetime import datetime, timezone

from sqlalchemy import select, func, update, delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.status import ProjectStatusOrder, TaskStatus
from app.models.task import Task


def get_public_status_slug(status: TaskStatus) -> str:
    if status.project_id is None:
        return status.slug
    suffix = f"-{status.project_id.hex[:8]}"
    return status.slug[:-len(suffix)] if status.slug.endswith(suffix) else status.slug


class StatusDAO:
    async def ensure_project_statuses(self, db: AsyncSession, project_id: UUID) -> List[TaskStatus]:
        templates = [
            ("todo", "To Do", "#6366f1", 1),
            ("in-progress", "In Progress", "#3b82f6", 2),
            ("completed", "Completed", "#10b981", 3),
        ]
        suffix = f"-{project_id.hex[:8]}"

        existing_result = await db.execute(
            select(TaskStatus).where(
                TaskStatus.project_id == project_id,
                TaskStatus.is_deleted.is_(False),
            )
        )
        existing = list(existing_result.scalars().all())
        order_result = await db.execute(
            select(ProjectStatusOrder.status_id, ProjectStatusOrder.order_num).where(
                ProjectStatusOrder.project_id == project_id
            )
        )
        existing_orders = dict(order_result.all())
        by_public_slug = {
            get_public_status_slug(status).lower(): status for status in existing
        }

        for slug, label, color, order_num in templates:
            status = by_public_slug.get(slug)
            internal_slug = f"{slug}{suffix}"
            if status is None:
                status = TaskStatus(
                    project_id=project_id,
                    slug=internal_slug,
                    label=label,
                    color=color,
                    is_default=True,
                    order_num=order_num,
                )
                db.add(status)
                await db.flush()
            elif status.slug != internal_slug:
                old_slug = status.slug
                await db.execute(
                    update(Task)
                    .where(Task.project_id == project_id, Task.status_slug == old_slug)
                    .values(status_slug=internal_slug, updated_at=datetime.now(timezone.utc))
                )
                status.slug = internal_slug
                status.label = label
                status.color = color
                status.is_default = True
                status.order_num = order_num
                await db.flush()

        active_result = await db.execute(
            select(TaskStatus).where(
                TaskStatus.project_id == project_id,
                TaskStatus.is_deleted.is_(False),
            )
        )
        active_statuses = list(active_result.scalars().all())
        known_ids = {status.id for status in active_statuses}
        order_by_id = {
            status_id: order_num
            for status_id, order_num in existing_orders.items()
            if status_id in known_ids
        }
        used_orders = set(order_by_id.values())
        next_order = max(used_orders, default=0) + 1

        for status in active_statuses:
            if status.id in order_by_id:
                continue
            preferred_order = status.order_num
            if preferred_order in used_orders:
                preferred_order = next_order
                next_order += 1
            order_by_id[status.id] = preferred_order
            used_orders.add(preferred_order)

        status_by_id = {status.id: status for status in active_statuses}
        ordered_ids = sorted(
            order_by_id,
            key=lambda status_id: (
                order_by_id[status_id],
                status_by_id[status_id].created_at,
            ),
        )
        await db.execute(
            delete(ProjectStatusOrder).where(
                ProjectStatusOrder.project_id == project_id
            )
        )
        db.add_all(
            ProjectStatusOrder(
                project_id=project_id,
                status_id=status_id,
                order_num=index,
            )
            for index, status_id in enumerate(ordered_ids, start=1)
        )

        await db.commit()

        result = await db.execute(
            select(TaskStatus).where(
                TaskStatus.project_id == project_id,
                TaskStatus.is_deleted.is_(False),
            )
        )
        statuses = list(result.scalars().all())
        return [status for status in statuses if get_public_status_slug(status) in {
            "todo", "in-progress", "completed"
        }]

    async def get_all_active(
        self,
        db: AsyncSession,
        project_id: UUID | None = None,
        include_all: bool = False,
    ) -> List[TaskStatus]:
        conditions = [TaskStatus.is_deleted.is_(False)]
        if project_id is not None:
            conditions.append(TaskStatus.project_id == project_id)
        elif not include_all:
            conditions.append(TaskStatus.project_id.is_(None))
        result = await db.execute(
            select(TaskStatus)
            .where(*conditions)
            .order_by(TaskStatus.order_num.asc(), TaskStatus.created_at.asc())
        )
        statuses = list(result.scalars().all())

        if project_id is not None and not statuses:
            fallback_result = await db.execute(
                select(TaskStatus)
                .where(
                    TaskStatus.project_id.is_(None),
                    TaskStatus.is_deleted.is_(False),
                )
                .order_by(TaskStatus.order_num.asc(), TaskStatus.created_at.asc())
            )
            statuses = list(fallback_result.scalars().all())

        if project_id is not None and statuses:
            order_result = await db.execute(
                select(ProjectStatusOrder.status_id, ProjectStatusOrder.order_num)
                .where(ProjectStatusOrder.project_id == project_id)
            )
            project_orders = dict(order_result.all())
            for item in statuses:
                item.order_num = project_orders.get(item.id, item.order_num)
            statuses.sort(key=lambda item: (item.order_num, item.created_at))

        return statuses

    async def get_by_id(
        self,
        db: AsyncSession,
        status_id: Union[UUID, str],
        include_deleted: bool = False,
    ) -> Optional[TaskStatus]:
        status_str = str(status_id).strip()
        try:
            status_uuid = UUID(status_str)
            condition = TaskStatus.id == status_uuid
        except (ValueError, TypeError):
            condition = func.lower(TaskStatus.slug) == func.lower(status_str)

        query = select(TaskStatus).where(condition)
        if not include_deleted:
            query = query.where(TaskStatus.is_deleted.is_(False))
        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def get_by_public_slug(self, db: AsyncSession, slug: str, project_id: UUID) -> Optional[TaskStatus]:
        statuses = await self.get_all_active(db, project_id)
        clean_slug = slug.strip().lower()
        for status in statuses:
            if get_public_status_slug(status).lower() == clean_slug:
                return status
        return None

    async def get_by_slug(
        self,
        db: AsyncSession,
        slug: str,
        project_id: UUID | None = None,
        include_deleted: bool = False,
    ) -> Optional[TaskStatus]:
        query = select(TaskStatus).where(func.lower(TaskStatus.slug) == func.lower(slug.strip()))
        query = query.where(TaskStatus.project_id == project_id if project_id is not None else TaskStatus.project_id.is_(None))
        if not include_deleted:
            query = query.where(TaskStatus.is_deleted.is_(False))
        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def get_by_slug_any_project(
        self,
        db: AsyncSession,
        slug: str,
        include_deleted: bool = False,
    ) -> Optional[TaskStatus]:
        query = select(TaskStatus).where(func.lower(TaskStatus.slug) == func.lower(slug.strip()))
        if not include_deleted:
            query = query.where(TaskStatus.is_deleted.is_(False))
        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def count_active(self, db: AsyncSession, project_id: UUID | None = None) -> int:
        conditions = [TaskStatus.is_deleted.is_(False)]
        if project_id is not None:
            conditions.append(TaskStatus.project_id == project_id)
        else:
            conditions.append(TaskStatus.project_id.is_(None))
        result = await db.execute(select(func.count(TaskStatus.id)).where(*conditions))
        count = result.scalar() or 0
        if project_id is not None and count == 0:
            fallback_result = await db.execute(
                select(func.count(TaskStatus.id)).where(
                    TaskStatus.project_id.is_(None),
                    TaskStatus.is_deleted.is_(False),
                )
            )
            count = fallback_result.scalar() or 0
        return count

    async def set_orders(
        self,
        db: AsyncSession,
        project_id: UUID,
        slug_orders: list[tuple[str, int]],
    ) -> None:
        statuses = await self.get_all_active(db, project_id)
        requested_slugs = [slug.strip().lower() for slug, _ in slug_orders]
        slug_map = {
            get_public_status_slug(status).lower(): status
            for status in statuses
        }
        if (
            len(requested_slugs) != len(set(requested_slugs))
            or set(requested_slugs) != set(slug_map)
        ):
            raise ValueError("One or more statuses do not belong to this project.")
        await db.execute(delete(ProjectStatusOrder).where(ProjectStatusOrder.project_id == project_id))
        db.add_all([
            ProjectStatusOrder(
                project_id=project_id,
                status_id=slug_map[slug.lower()].id,
                order_num=order_num,
            )
            for slug, order_num in slug_orders
        ])
        await db.commit()

    async def _get_statuses_by_slugs(self, db: AsyncSession, slugs: list[str]) -> List[TaskStatus]:
        result = await db.execute(
            select(TaskStatus).where(func.lower(TaskStatus.slug).in_([slug.lower() for slug in slugs]))
        )
        return list(result.scalars().all())

    async def create(
        self,
        db: AsyncSession,
        status_data: dict,
    ) -> TaskStatus:
        status = TaskStatus(**status_data)
        db.add(status)
        await db.commit()
        await db.refresh(status)
        return status

    async def soft_delete(
        self,
        db: AsyncSession,
        status: TaskStatus,
    ) -> bool:
        # Move any active tasks from this deleted status back to default 'todo'
        fallback_conditions = [Task.status_slug == status.slug, Task.is_deleted.is_(False)]
        if status.project_id is not None:
            fallback_conditions.append(Task.project_id == status.project_id)
            project_todo = await self.get_by_public_slug(db, "todo", status.project_id)
            fallback_slug = project_todo.slug if project_todo else "todo"
        else:
            fallback_slug = "todo"
        await db.execute(
            update(Task)
            .where(*fallback_conditions)
            .values(status_slug=fallback_slug, updated_at=datetime.now(timezone.utc))
        )
        await db.execute(
            delete(ProjectStatusOrder).where(
                ProjectStatusOrder.status_id == status.id,
            )
        )
        status.is_deleted = True
        status.updated_at = datetime.now(timezone.utc)
        await db.commit()
        return True


status_dao = StatusDAO()
