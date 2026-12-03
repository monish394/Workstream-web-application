import logging
from typing import Optional, List
from uuid import UUID
from datetime import datetime, timezone, timedelta

from sqlalchemy import select, or_
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.redis import redis_client
from app.dao.task_dao import task_dao
from app.dao.project_dao import project_dao
from app.dao.status_dao import status_dao
from app.dao.user_dao import user_dao
from app.exceptions.base import AppException
from app.exceptions.project_exceptions import ProjectNotFoundException
from app.exceptions.task_exceptions import (
    TaskNotFoundException,
    TaskTitleAlreadyExistsException,
    AssigneeNotFoundException,
    AssigneeNotInProjectException,
    CommentNotFoundException,
    EmptyCommentException,
    UnauthorizedCommentDeletionException,
)
from app.models.task import Task
from app.models.activity import Activity
from app.models.status import TaskStatus
from app.models.user import User
from app.schemas.auth import MessageResponse
from app.schemas.comment import TaskCommentCreateRequest, TaskCommentResponse
from app.schemas.task import TaskCreateRequest, TaskUpdateRequest, TaskResponse

logger = logging.getLogger("workstream.tasks")


def _to_task_response(task: Task) -> TaskResponse:
    comments_resp = []
    for c in getattr(task, "comments", []) or []:
        if not c.is_deleted:
            comments_resp.append(
                TaskCommentResponse(
                    id=c.id,
                    task_id=c.task_id,
                    user_id=c.user_id,
                    author_name=c.author.name if getattr(c, "author", None) else "User",
                    author_role=c.author.role if getattr(c, "author", None) else "member",
                    content=c.content,
                    created_at=c.created_at,
                )
            )

    assignee_name = None
    if getattr(task, "assignee", None):
        assignee_name = task.assignee.name

    return TaskResponse(
        id=task.id,
        project_id=task.project_id,
        title=task.title,
        description=task.description or "",
        status_slug=task.status_slug,
        status=task.status_slug,
        priority=task.priority,
        assignee_id=task.assignee_id,
        assignee_name=assignee_name,
        start_date=task.start_date,
        due_date=task.due_date,
        tags=task.tags or [],
        created_by=task.created_by,
        created_at=task.created_at,
        updated_at=task.updated_at,
        is_deleted=task.is_deleted,
        comments=comments_resp,
    )


class TaskService:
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
        tasks = await task_dao.get_all(
            db,
            project_id=project_id,
            assignee_id=assignee_id,
            status_slug=status_slug,
            priority=priority,
            search=search,
            include_deleted=include_deleted,
        )
        return [_to_task_response(t) for t in tasks]

    async def create_task(
        self,
        db: AsyncSession,
        payload: TaskCreateRequest,
        current_admin: User,
    ) -> TaskResponse:
        clean_title = payload.title.strip()
        if len(clean_title) < 3:
            raise AppException(
                status_code=422,
                message="Task title must be at least 3 characters.",
                error_code="VALIDATION_ERROR",
                details={"field": "title", "min_length": 3},
            )

        # 1. Verify parent project exists and is active
        project = await project_dao.get_by_id(db, payload.project_id)
        if not project or project.is_deleted:
            raise ProjectNotFoundException(
                "Project does not exist.",
                details={"project_id": str(payload.project_id)},
            )

        # 1b. Verify task title is unique within the project
        existing_task = await task_dao.get_by_title_and_project(
            db, project_id=payload.project_id, title=clean_title
        )
        if existing_task:
            raise TaskTitleAlreadyExistsException(
                f"A task with the title '{clean_title}' already exists in this project.",
                details={"title": clean_title, "project_id": str(payload.project_id)},
            )

        # 2. Verify assignee exists and belongs to this project if provided
        if payload.assignee_id:
            assignee = await user_dao.get_by_id(db, payload.assignee_id)
            if not assignee or assignee.is_deleted:
                raise AssigneeNotFoundException(
                    "Assignee user ID does not exist.",
                    details={"assignee_id": str(payload.assignee_id)},
                )

            project_member_ids = await project_dao.get_member_ids(db, payload.project_id)
            valid_assignees = set(project_member_ids)
            if project.created_by:
                valid_assignees.add(project.created_by)

            if payload.assignee_id not in valid_assignees:
                raise AssigneeNotInProjectException(
                    "Assignee must be an assigned member of this project.",
                    details={
                        "assignee_id": str(payload.assignee_id),
                        "project_id": str(payload.project_id),
                    },
                )

        # 3. Verify status_slug exists in task_statuses, or fallback to 'todo'
        clean_slug = (payload.status_slug or "todo").strip().lower()
        status_row = await status_dao.get_by_public_slug(db, clean_slug, payload.project_id)
        if status_row:
            clean_slug = status_row.slug
        if not status_row:
            # Fallback to default or first available status
            res_default = await db.execute(
                select(TaskStatus).where(TaskStatus.is_default.is_(True)).limit(1)
            )
            fallback = res_default.scalar_one_or_none()
            clean_slug = fallback.slug if fallback else "todo"

        due_date = payload.due_date
        if not due_date:
            due_date = datetime.now(timezone.utc) + timedelta(days=7)

        task_data = {
            "project_id": payload.project_id,
            "title": clean_title,
            "description": (payload.description or "").strip(),
            "status_slug": clean_slug,
            "priority": (payload.priority or "medium").strip().lower(),
            "assignee_id": payload.assignee_id,
            "created_by": current_admin.id,
            "start_date": payload.start_date,
            "due_date": due_date,
            "tags": payload.tags or [],
        }

        created = await task_dao.create(db, task_data)
        logger.info("Task created: id=%s title='%s' in project=%s by admin=%s", created.id, created.title, payload.project_id, current_admin.id)

        # 4. Dispatch activity notification to assignee
        if created.assignee_id:
            try:
                activity = Activity(
                    user_id=created.assignee_id,
                    actor_name=current_admin.name,
                    type="task_assigned",
                    message=f"You were assigned to task: '{created.title}'",
                    project_id=created.project_id,
                    task_id=created.id,
                )
                db.add(activity)
                await db.commit()
            except Exception as e:
                logger.warning("Error creating activity notification for task assignee: %s", str(e))

        # 5. Invalidate analytics caches
        try:
            keys = await redis_client.keys("cache:analytics:*")
            if keys:
                await redis_client.delete(*keys)
        except Exception as e:
            logger.warning("Redis error invalidating analytics cache on task create: %s", str(e))

        return _to_task_response(created)

    async def get_task_by_id(
        self,
        db: AsyncSession,
        task_id: UUID,
    ) -> TaskResponse:
        task = await task_dao.get_by_id(db, task_id)
        if not task or task.is_deleted:
            raise TaskNotFoundException(
                "Task not found.",
                details={"task_id": str(task_id)},
            )
        return _to_task_response(task)

    async def update_task(
        self,
        db: AsyncSession,
        task_id: UUID,
        payload: TaskUpdateRequest,
        current_user: User,
    ) -> TaskResponse:
        task = await task_dao.get_by_id(db, task_id, include_deleted=True)
        if not task:
            raise TaskNotFoundException(
                "Task not found.",
                details={"task_id": str(task_id)},
            )

        # If task is currently soft-deleted, only allow update if restoring (is_deleted: false)
        if task.is_deleted:
            if payload.is_deleted is not False:
                raise TaskNotFoundException(
                    "Task not found.",
                    details={"task_id": str(task_id)},
                )
            # Verify parent project exists and is active before restoring
            project = await project_dao.get_by_id(db, task.project_id)
            if not project or project.is_deleted:
                raise ProjectNotFoundException(
                    "Parent project does not exist or has been deleted.",
                    details={"project_id": str(task.project_id)},
                )

        update_data = {}
        activities_to_create = []

        if payload.is_deleted is not None:
            update_data["is_deleted"] = payload.is_deleted


        if payload.title is not None:
            clean_title = payload.title.strip()
            if len(clean_title) < 3:
                raise AppException(
                    status_code=422,
                    message="Task title must be at least 3 characters.",
                    error_code="VALIDATION_ERROR",
                    details={"field": "title", "min_length": 3},
                )
            existing = await task_dao.get_by_title_and_project(
                db, project_id=task.project_id, title=clean_title, exclude_id=task.id
            )
            if existing:
                raise TaskTitleAlreadyExistsException(
                    f"A task with the title '{clean_title}' already exists in this project.",
                    details={"title": clean_title, "project_id": str(task.project_id)},
                )
            update_data["title"] = clean_title

        if payload.description is not None:
            update_data["description"] = payload.description.strip()

        if payload.status_slug is not None:
            clean_slug = payload.status_slug.strip().lower()
            status_row = await status_dao.get_by_public_slug(db, clean_slug, task.project_id)
            if not status_row:
                raise AppException(
                    status_code=400,
                    message=f"Target status '{clean_slug}' is not valid for this task.",
                    error_code="INVALID_STATUS_TRANSITION",
                    details={"status_slug": clean_slug},
                )
            stored_slug = status_row.slug
            if stored_slug != task.status_slug:
                update_data["status_slug"] = stored_slug
                notify_user_id = (
                    task.assignee_id
                    if task.assignee_id and task.assignee_id != current_user.id
                    else (
                        task.created_by
                        if task.created_by and task.created_by != current_user.id
                        else current_user.id
                    )
                )
                activity_type = "task_completed" if clean_slug == "completed" else "task_status_changed"
                activities_to_create.append(
                    Activity(
                        user_id=notify_user_id,
                        actor_name=current_user.name,
                        type=activity_type,
                        message=f"Task '{task.title}' status was updated to '{clean_slug}' by {current_user.name}",
                        project_id=task.project_id,
                        task_id=task.id,
                    )
                )

        if payload.priority is not None:
            update_data["priority"] = payload.priority.strip().lower()

        if payload.assignee_id is not None:
            if payload.assignee_id != task.assignee_id:
                assignee = await user_dao.get_by_id(db, payload.assignee_id)
                if not assignee or assignee.is_deleted:
                    raise AssigneeNotFoundException(
                        "Assignee user ID does not exist.",
                        details={"assignee_id": str(payload.assignee_id)},
                    )

                project_member_ids = await project_dao.get_member_ids(db, task.project_id)
                project = await project_dao.get_by_id(db, task.project_id)
                valid_assignees = set(project_member_ids)
                if project and project.created_by:
                    valid_assignees.add(project.created_by)

                if payload.assignee_id not in valid_assignees:
                    raise AssigneeNotInProjectException(
                        "Assignee must be an assigned member of this project.",
                        details={
                            "assignee_id": str(payload.assignee_id),
                            "project_id": str(task.project_id),
                        },
                    )
                update_data["assignee_id"] = payload.assignee_id
                if payload.assignee_id != current_user.id:
                    activities_to_create.append(
                        Activity(
                            user_id=payload.assignee_id,
                            actor_name=current_user.name,
                            type="task_assigned",
                            message=f"You were assigned to task: '{task.title}' by {current_user.name}",
                            project_id=task.project_id,
                            task_id=task.id,
                        )
                    )

        if payload.start_date is not None:
            update_data["start_date"] = payload.start_date

        if payload.due_date is not None:
            update_data["due_date"] = payload.due_date

        if payload.tags is not None:
            update_data["tags"] = payload.tags

        updated = await task_dao.update(db, task, update_data)

        for act in activities_to_create:
            try:
                db.add(act)
                await db.commit()
            except Exception as e:
                logger.warning("Error creating activity notification: %s", str(e))

        try:
            keys = await redis_client.keys("cache:analytics:*")
            if keys:
                await redis_client.delete(*keys)
        except Exception as e:
            logger.warning("Redis error invalidating analytics cache on task update: %s", str(e))

        return _to_task_response(updated)

    async def delete_task(
        self,
        db: AsyncSession,
        task_id: UUID,
        current_admin: User,
        permanent: bool = False,
    ) -> MessageResponse:
        task = await task_dao.get_by_id(db, task_id, include_deleted=permanent)
        if not task or (task.is_deleted and not permanent):
            raise TaskNotFoundException(
                "Task not found.",
                details={"task_id": str(task_id)},
            )

        if permanent:
            if not task.is_deleted:
                raise AppException(
                    409,
                    "Only soft-deleted tasks can be permanently deleted.",
                    "TASK_NOT_SOFT_DELETED",
                    details={"task_id": str(task_id)},
                )
            await task_dao.permanently_delete(db, task)
            logger.info("Task permanently deleted: id=%s by admin=%s", task_id, current_admin.id)
            message = "Task permanently deleted."
        else:
            await task_dao.soft_delete(db, task)
            logger.info("Task soft-deleted: id=%s by admin=%s", task_id, current_admin.id)
            message = "Task deleted successfully."

        try:
            keys = await redis_client.keys("cache:analytics:*")
            if keys:
                await redis_client.delete(*keys)
        except Exception as e:
            logger.warning("Redis error invalidating analytics cache on task delete: %s", str(e))

        return MessageResponse(
            success=True,
            message=message,
        )

    async def create_comment(
        self,
        db: AsyncSession,
        task_id: UUID,
        payload: TaskCommentCreateRequest,
        current_user: User,
    ) -> TaskCommentResponse:
        task = await task_dao.get_by_id(db, task_id)
        if not task or task.is_deleted:
            raise TaskNotFoundException(
                "Task not found.",
                details={"task_id": str(task_id)},
            )

        clean_content = payload.content.strip() if payload.content else ""
        if not clean_content:
            raise EmptyCommentException("Comment content cannot be empty.")

        comment = await task_dao.create_comment(
            db,
            {
                "task_id": task_id,
                "user_id": current_user.id,
                "content": clean_content,
            },
        )

        # Record activity notification for comment
        notify_user_id = (
            task.assignee_id
            if task.assignee_id and task.assignee_id != current_user.id
            else (
                task.created_by
                if task.created_by and task.created_by != current_user.id
                else current_user.id
            )
        )
        try:
            act = Activity(
                user_id=notify_user_id,
                actor_name=current_user.name,
                type="task_comment",
                message=f"{current_user.name} commented on task: '{task.title}'",
                project_id=task.project_id,
                task_id=task.id,
            )
            db.add(act)
            await db.commit()
        except Exception as e:
            logger.warning("Error creating activity notification for comment: %s", str(e))

        return TaskCommentResponse(
            id=comment.id,
            task_id=comment.task_id,
            user_id=comment.user_id,
            author_name=comment.author.name if comment.author else current_user.name,
            author_role=comment.author.role if comment.author else current_user.role,
            content=comment.content,
            created_at=comment.created_at,
        )

    async def delete_comment(
        self,
        db: AsyncSession,
        task_id: UUID,
        comment_id: UUID,
        current_user: User,
    ) -> MessageResponse:
        task = await task_dao.get_by_id(db, task_id)
        if not task or task.is_deleted:
            raise TaskNotFoundException(
                "Task not found.",
                details={"task_id": str(task_id)},
            )

        comment = await task_dao.get_comment_by_id(db, comment_id)
        if not comment or comment.is_deleted or comment.task_id != task_id:
            raise CommentNotFoundException(
                "Comment not found.",
                details={"comment_id": str(comment_id)},
            )

        if current_user.role != "admin" and comment.user_id != current_user.id:
            raise UnauthorizedCommentDeletionException(
                "You do not have permission to delete this comment.",
                details={"comment_id": str(comment_id), "user_id": str(current_user.id)},
            )

        await task_dao.soft_delete_comment(db, comment)
        logger.info("Comment soft-deleted: id=%s by user=%s", comment_id, current_user.id)

        return MessageResponse(
            success=True,
            message="Comment deleted successfully.",
        )


task_service = TaskService()
