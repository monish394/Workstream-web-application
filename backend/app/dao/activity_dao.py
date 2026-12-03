from typing import Optional, List, Union
from uuid import UUID
from datetime import datetime, timezone

from sqlalchemy import or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.activity import Activity
from app.models.task import Task


class ActivityDAO:
    async def get_activities(
        self,
        db: AsyncSession,
        user_id: Optional[UUID] = None,
        unread_only: bool = False,
    ) -> List[Activity]:
        query = (
            select(Activity)
            .where(Activity.is_deleted.is_(False))
            .order_by(Activity.created_at.desc())
        )
        if user_id is not None:
            assigned_task_ids = select(Task.id).where(
                Task.assignee_id == user_id,
                Task.is_deleted.is_(False),
            )
            query = query.where(
                or_(
                    Activity.user_id == user_id,
                    Activity.task_id.in_(assigned_task_ids),
                )
            )
        if unread_only:
            query = query.where(Activity.is_read.is_(False))

        result = await db.execute(query)
        return list(result.scalars().all())

    async def get_by_id(
        self,
        db: AsyncSession,
        activity_id: Union[UUID, str],
        include_deleted: bool = False,
    ) -> Optional[Activity]:
        try:
            act_uuid = UUID(str(activity_id))
            condition = Activity.id == act_uuid
        except (ValueError, TypeError):
            return None

        query = select(Activity).where(condition)
        if not include_deleted:
            query = query.where(Activity.is_deleted.is_(False))

        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def mark_single_read(
        self,
        db: AsyncSession,
        activity: Activity,
    ) -> Activity:
        activity.is_read = True
        activity.updated_at = datetime.now(timezone.utc)
        await db.commit()
        await db.refresh(activity)
        return activity

    async def mark_all_read(
        self,
        db: AsyncSession,
        user_id: Optional[UUID] = None,
    ) -> int:
        query = (
            update(Activity)
            .where(
                Activity.is_read.is_(False),
                Activity.is_deleted.is_(False),
            )
            .values(is_read=True, updated_at=datetime.now(timezone.utc))
        )
        if user_id is not None:
            assigned_task_ids = select(Task.id).where(
                Task.assignee_id == user_id,
                Task.is_deleted.is_(False),
            )
            query = query.where(
                or_(
                    Activity.user_id == user_id,
                    Activity.task_id.in_(assigned_task_ids),
                )
            )
        result = await db.execute(query)
        await db.commit()
        return result.rowcount


activity_dao = ActivityDAO()
