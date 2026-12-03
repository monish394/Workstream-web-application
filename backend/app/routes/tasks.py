from typing import List, Optional
from uuid import UUID
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user, require_role
from app.handlers.task_handler import task_handler
from app.models.user import User
from app.schemas.auth import MessageResponse
from app.schemas.comment import TaskCommentCreateRequest, TaskCommentResponse
from app.schemas.task import TaskCreateRequest, TaskUpdateRequest, TaskResponse

router = APIRouter(prefix="/tasks", tags=["Tasks"])


@router.get(
    "",
    response_model=List[TaskResponse],
    status_code=status.HTTP_200_OK,
    summary="Retrieve tasks with advanced multi-criteria filtering",
)
async def get_all_tasks(
    project_id: Optional[UUID] = Query(None, alias="projectId", description="Filter by parent project UUID"),
    project_id_snake: Optional[UUID] = Query(None, alias="project_id", include_in_schema=False),
    assignee_id: Optional[UUID] = Query(None, alias="assigneeId", description="Filter by assigned member UUID"),
    assignee_id_snake: Optional[UUID] = Query(None, alias="assignee_id", include_in_schema=False),
    status_slug: Optional[str] = Query(None, alias="status", description="Filter by status slug (e.g. 'todo', 'in-progress')"),
    status_slug_snake: Optional[str] = Query(None, alias="status_slug", include_in_schema=False),
    priority: Optional[str] = Query(None, pattern="^(low|medium|high)$", description="Filter by priority ('low', 'medium', 'high')"),
    search: Optional[str] = Query(None, description="Search term across title and description"),
    include_deleted: bool = Query(False, alias="includeDeleted", description="Include soft-deleted tasks (admins only)"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Fetches tasks filtered by project, assignee, status, priority, or search term.
    Excludes soft-deleted records. Available to all authenticated workspace members.
    """
    effective_project_id = project_id or project_id_snake
    effective_assignee_id = assignee_id or assignee_id_snake
    effective_status = status_slug or status_slug_snake
    if include_deleted and current_user.role != "admin":
        include_deleted = False

    return await task_handler.get_all_tasks(
        db=db,
        project_id=effective_project_id,
        assignee_id=effective_assignee_id,
        status_slug=effective_status,
        priority=priority,
        search=search,
        include_deleted=include_deleted,
    )


@router.post(
    "",
    response_model=TaskResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new task inside a project (Admin only)",
)
async def create_task(
    payload: TaskCreateRequest,
    current_admin: User = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
):
    """
    Creates a new task within a project workspace and dispatches an assignment notification.
    Admin privileges required.
    """
    return await task_handler.create_task(db=db, payload=payload, current_admin=current_admin)


@router.get(
    "/{task_id}",
    response_model=TaskResponse,
    status_code=status.HTTP_200_OK,
    summary="Retrieve task details along with threaded comments",
)
async def get_task_by_id(
    task_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Fetches task details along with its threaded comments.
    Available to all authenticated members.
    """
    return await task_handler.get_task_by_id(db=db, task_id=task_id)


@router.patch(
    "/{task_id}",
    response_model=TaskResponse,
    status_code=status.HTTP_200_OK,
    summary="Update task status, priority, or details",
)
async def update_task(
    task_id: UUID,
    payload: TaskUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Updates task fields, generates status change notifications, and clears Redis analytics caches.
    Open to both Admins and Members.
    """
    return await task_handler.update_task(
        db=db, task_id=task_id, payload=payload, current_user=current_user
    )


@router.delete(
    "/{task_id}",
    response_model=MessageResponse,
    status_code=status.HTTP_200_OK,
    summary="Soft delete a task (Admin only)",
)
async def delete_task(
    task_id: UUID,
    permanent: bool = Query(
        False,
        description="Permanently remove a previously soft-deleted task (admin only)",
    ),
    current_admin: User = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
):
    """
    Soft-deletes a task by default. Set permanent=true to remove a previously
    soft-deleted task and its comments. Admin privileges required.
    """
    return await task_handler.delete_task(
        db=db,
        task_id=task_id,
        current_admin=current_admin,
        permanent=permanent,
    )


@router.post(
    "/{task_id}/comments",
    response_model=TaskCommentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Post a comment on a task",
)
async def create_comment(
    task_id: UUID,
    payload: TaskCommentCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Posts a comment on a task and notifies the task assignee.
    Available to all authenticated workspace members.
    """
    return await task_handler.create_comment(
        db=db, task_id=task_id, payload=payload, current_user=current_user
    )


@router.delete(
    "/{task_id}/comments/{comment_id}",
    response_model=MessageResponse,
    status_code=status.HTTP_200_OK,
    summary="Soft-delete a task comment (Author or Admin only)",
)
async def delete_comment(
    task_id: UUID,
    comment_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Soft-deletes a comment (allowed by the comment author or an Admin).
    """
    return await task_handler.delete_comment(
        db=db, task_id=task_id, comment_id=comment_id, current_user=current_user
    )


# Compatibility aliases for frontend conventions
@router.post(
    "/comments",
    response_model=TaskCommentResponse,
    status_code=status.HTTP_201_CREATED,
    include_in_schema=False,
)
async def create_comment_compat(
    payload: dict,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    raw_task_id = payload.get("taskId") or payload.get("task_id")
    if not raw_task_id:
        raise AppException(422, "Task ID is required.", "VALIDATION_ERROR")
    task_id = UUID(str(raw_task_id))
    content = payload.get("content") or payload.get("text") or ""
    req = TaskCommentCreateRequest(content=content)
    return await task_handler.create_comment(
        db=db, task_id=task_id, payload=req, current_user=current_user
    )


@router.delete(
    "/comments",
    response_model=MessageResponse,
    status_code=status.HTTP_200_OK,
    include_in_schema=False,
)
async def delete_comment_compat(
    task_id: Optional[UUID] = Query(None, alias="taskId"),
    comment_id: Optional[UUID] = Query(None, alias="commentId"),
    body: Optional[dict] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    eff_task_id = task_id
    eff_comment_id = comment_id
    if body and isinstance(body, dict):
        if not eff_task_id and (body.get("taskId") or body.get("task_id")):
            eff_task_id = UUID(str(body.get("taskId") or body.get("task_id")))
        if not eff_comment_id and (body.get("commentId") or body.get("comment_id")):
            eff_comment_id = UUID(str(body.get("commentId") or body.get("comment_id")))

    if not eff_task_id or not eff_comment_id:
        raise AppException(422, "taskId and commentId are required.", "VALIDATION_ERROR")

    return await task_handler.delete_comment(
        db=db, task_id=eff_task_id, comment_id=eff_comment_id, current_user=current_user
    )
