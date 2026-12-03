from typing import List, Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user, require_role
from app.handlers.project_handler import project_handler
from app.models.user import User
from app.schemas.auth import MessageResponse
from app.schemas.project import (
    ProjectCreateRequest,
    ProjectUpdateRequest,
    ProjectResponse,
)

router = APIRouter(prefix="/projects", tags=["Projects"])


@router.get(
    "",
    response_model=List[ProjectResponse],
    status_code=status.HTTP_200_OK,
    summary="Retrieve all active projects",
)
async def get_all_projects(
    status_filter: Optional[str] = Query(
        None,
        alias="status",
        pattern="^(active|completed|archived)$",
        description="Filter projects by status",
    ),
    include_deleted: bool = Query(False, alias="includeDeleted", description="Include soft-deleted projects (admins only)"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Returns all non-deleted projects in the workspace.
    Available to all authenticated users (both Admins and Members).
    """
    if include_deleted and current_user.role != "admin":
        include_deleted = False
    return await project_handler.get_all_projects(db, status_filter=status_filter, include_deleted=include_deleted)


@router.post(
    "",
    response_model=ProjectResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new project workspace (Admin only)",
)
async def create_project(
    payload: ProjectCreateRequest,
    current_admin: User = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
):
    """
    Creates a new project workspace with assigned team collaborators.
    Enforces minimum 3 characters for project name and at least 1 valid collaborator.
    Admin privileges required.
    """
    return await project_handler.create_project(db, payload, current_admin)


@router.get(
    "/{project_id}",
    response_model=ProjectResponse,
    status_code=status.HTTP_200_OK,
    summary="Get project details by project ID",
)
async def get_project_by_id(
    project_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Returns single project metadata and assigned collaborator list.
    Available to all authenticated users.
    """
    return await project_handler.get_project_by_id(db, project_id)


@router.patch(
    "/{project_id}",
    response_model=ProjectResponse,
    status_code=status.HTTP_200_OK,
    summary="Update project metadata or collaborators (Admin only)",
)
@router.put(
    "/{project_id}",
    response_model=ProjectResponse,
    status_code=status.HTTP_200_OK,
    include_in_schema=False,
)
async def update_project(
    project_id: str,
    payload: ProjectUpdateRequest,
    current_admin: User = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
):
    """
    Updates project name, description, status, or assigned collaborator roster.
    Guards against removing collaborators who currently have active assigned tasks.
    Admin privileges required.
    """
    return await project_handler.update_project(db, project_id, payload, current_admin)


@router.delete(
    "/{project_id}",
    response_model=MessageResponse,
    status_code=status.HTTP_200_OK,
    summary="Soft-delete project and cascade to tasks (Admin only)",
)
async def delete_project(
    project_id: str,
    permanent: bool = Query(
        False,
        description="Permanently remove a previously soft-deleted project and its contents (admin only)",
    ),
    current_admin: User = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
):
    """
    Soft-deletes a project by default and cascades to its tasks. Set permanent=true
    to remove a previously soft-deleted project and its contents. Admin privileges required.
    """
    return await project_handler.delete_project(
        db,
        project_id,
        current_admin,
        permanent=permanent,
    )
