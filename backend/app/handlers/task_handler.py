from typing import List, Optional
from uuid import UUID
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User
from app.schemas.auth import MessageResponse
from app.schemas.comment import TaskCommentCreateRequest, TaskCommentResponse
from app.schemas.task import TaskCreateRequest, TaskUpdateRequest, TaskResponse
from app.services.task_service import task_service


class TaskHandler:
    async def get_all_tasks(
        self,
        db: AsyncSession,
        project_id: Optional[UUID] = None,
        assignee_id: Optional[UUID] = None,
        status_slug: Optional[str] = None,
        priority: Optional[str] = None,
        search: Optional[str] = None,
        include_deleted: bool = False,
    ) -> List[TaskResponse]:
        return await task_service.get_all_tasks(
            db,
            project_id=project_id,
            assignee_id=assignee_id,
            status_slug=status_slug,
            priority=priority,
            search=search,
            include_deleted=include_deleted,
        )

    async def get_task_by_id(
        self,
        db: AsyncSession,
        task_id: UUID,
    ) -> TaskResponse:
        return await task_service.get_task_by_id(db, task_id)

    async def create_task(
        self,
        db: AsyncSession,
        payload: TaskCreateRequest,
        current_admin: User,
    ) -> TaskResponse:
        return await task_service.create_task(db, payload, current_admin)

    async def update_task(
        self,
        db: AsyncSession,
        task_id: UUID,
        payload: TaskUpdateRequest,
        current_user: User,
    ) -> TaskResponse:
        return await task_service.update_task(db, task_id, payload, current_user)

    async def delete_task(
        self,
        db: AsyncSession,
        task_id: UUID,
        current_admin: User,
        permanent: bool = False,
    ) -> MessageResponse:
        return await task_service.delete_task(
            db, task_id, current_admin, permanent=permanent
        )

    async def create_comment(
        self,
        db: AsyncSession,
        task_id: UUID,
        payload: TaskCommentCreateRequest,
        current_user: User,
    ) -> TaskCommentResponse:
        return await task_service.create_comment(
            db=db, task_id=task_id, payload=payload, current_user=current_user
        )

    async def delete_comment(
        self,
        db: AsyncSession,
        task_id: UUID,
        comment_id: UUID,
        current_user: User,
    ) -> MessageResponse:
        return await task_service.delete_comment(
            db=db, task_id=task_id, comment_id=comment_id, current_user=current_user
        )


task_handler = TaskHandler()
