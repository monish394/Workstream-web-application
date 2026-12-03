from typing import Optional, List
from uuid import UUID
from datetime import datetime, timezone

from sqlalchemy import select, and_, or_, func, delete
from sqlalchemy.orm import selectinload, joinedload
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.task import Task
from app.models.comment import TaskComment
from app.models.activity import Activity


class TaskDAO:
    async def get_by_id(
        self,
        db: AsyncSession,
        task_id: UUID,
        include_deleted: bool = False,
    ) -> Optional[Task]:
        query = (
            select(Task)
            .options(
                selectinload(Task.comments).joinedload(TaskComment.author),
                joinedload(Task.assignee),
            )
            .where(Task.id == task_id)
        )
        if not include_deleted:
            query = query.where(Task.is_deleted.is_(False))
        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def get_by_title_and_project(
        self,
        db: AsyncSession,
        project_id: UUID,
        title: str,
        exclude_id: Optional[UUID] = None,
        include_deleted: bool = False,
    ) -> Optional[Task]:
        clean = title.strip()
        conditions = [
            Task.project_id == project_id,
            func.lower(Task.title) == func.lower(clean),
        ]
        if not include_deleted:
            conditions.append(Task.is_deleted.is_(False))
        if exclude_id is not None:
            conditions.append(Task.id != exclude_id)

        query = select(Task).where(and_(*conditions))
        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def get_all(
        self,
        db: AsyncSession,
        project_id: Optional[UUID] = None,
        assignee_id: Optional[UUID] = None,
        status_slug: Optional[str] = None,
        priority: Optional[str] = None,
        search: Optional[str] = None,
        include_deleted: bool = False,
    ) -> List[Task]:
        query = (
            select(Task)
            .options(
                selectinload(Task.comments).joinedload(TaskComment.author),
                joinedload(Task.assignee),
            )
            .order_by(Task.created_at.desc())
        )
        conditions = []
        if not include_deleted:
            conditions.append(Task.is_deleted.is_(False))

        if project_id is not None:
            conditions.append(Task.project_id == project_id)

        if assignee_id is not None:
            conditions.append(Task.assignee_id == assignee_id)

        if status_slug is not None:
            conditions.append(Task.status_slug == status_slug.strip().lower())

        if priority is not None:
            conditions.append(Task.priority == priority.strip().lower())

        if search and search.strip():
            clean = search.strip().lower()
            conditions.append(
                or_(
                    func.lower(Task.title).contains(clean),
                    func.lower(Task.description).contains(clean),
                )
            )

        if conditions:
            query = query.where(and_(*conditions))

        result = await db.execute(query)
        return list(result.scalars().all())

    async def create(
        self,
        db: AsyncSession,
        task_data: dict,
    ) -> Task:
        task = Task(**task_data)
        db.add(task)
        await db.commit()
        await db.refresh(task)
        return await self.get_by_id(db, task.id)

    async def update(
        self,
        db: AsyncSession,
        task: Task,
        update_data: dict,
    ) -> Task:
        for key, val in update_data.items():
            setattr(task, key, val)
        task.updated_at = datetime.now(timezone.utc)
        await db.commit()
        await db.refresh(task)
        return await self.get_by_id(db, task.id, include_deleted=True)

    async def soft_delete(
        self,
        db: AsyncSession,
        task: Task,
    ) -> bool:
        task.is_deleted = True
        task.updated_at = datetime.now(timezone.utc)
        await db.commit()
        return True

    async def permanently_delete(
        self,
        db: AsyncSession,
        task: Task,
    ) -> None:
        await db.execute(delete(Activity).where(Activity.task_id == task.id))
        await db.execute(delete(TaskComment).where(TaskComment.task_id == task.id))
        await db.execute(delete(Task).where(Task.id == task.id))
        await db.commit()

    async def get_comment_by_id(
        self,
        db: AsyncSession,
        comment_id: UUID,
        include_deleted: bool = False,
    ) -> Optional[TaskComment]:
        query = (
            select(TaskComment)
            .options(joinedload(TaskComment.author))
            .where(TaskComment.id == comment_id)
        )
        if not include_deleted:
            query = query.where(TaskComment.is_deleted.is_(False))
        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def create_comment(
        self,
        db: AsyncSession,
        comment_data: dict,
    ) -> TaskComment:
        comment = TaskComment(**comment_data)
        db.add(comment)
        await db.commit()
        await db.refresh(comment)
        return await self.get_comment_by_id(db, comment.id)

    async def soft_delete_comment(
        self,
        db: AsyncSession,
        comment: TaskComment,
    ) -> bool:
        comment.is_deleted = True
        comment.updated_at = datetime.now(timezone.utc)
        await db.commit()
        return True


task_dao = TaskDAO()
