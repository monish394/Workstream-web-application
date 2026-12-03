from typing import List, Union
from uuid import UUID
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user, require_role
from app.handlers.status_handler import status_handler
from app.models.user import User
from app.schemas.auth import MessageResponse
from app.schemas.status import StatusCreateRequest, StatusReorderRequest, StatusResponse

router = APIRouter(prefix="/statuses", tags=["Task Statuses"])


@router.get(
    "",
    response_model=List[StatusResponse],
    status_code=status.HTTP_200_OK,
    summary="Retrieve active Kanban workflow statuses",
)
async def get_all_statuses(
    projectId: str | None = Query(None, alias="projectId"),
    includeAll: bool = Query(False, alias="includeAll"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Returns active Kanban columns ordered by order_num ASC.
    Available to all authenticated workspace members.
    """
    return await status_handler.get_all_statuses(db=db, project_id=projectId, include_all=includeAll)


@router.post(
    "",
    response_model=StatusResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a custom workflow column (Admin only)",
)
async def create_status(
    payload: StatusCreateRequest,
    current_admin: User = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
):
    """
    Allows Admins to add a custom workflow column (enforcing strict cap of 5 columns max).
    Admin privileges required.
    """
    return await status_handler.create_status(
        db=db, payload=payload, current_admin=current_admin
    )


@router.patch(
    "/reorder",
    response_model=List[StatusResponse],
    status_code=status.HTTP_200_OK,
    summary="Reorder project workflow statuses",
)
async def reorder_statuses(
    payload: StatusReorderRequest,
    current_admin: User = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
):
    return await status_handler.reorder_statuses(
        db=db, payload=payload, current_admin=current_admin
    )


@router.delete(
    "/{status_id}",
    response_model=MessageResponse,
    status_code=status.HTTP_200_OK,
    summary="Delete a custom workflow column (Admin only)",
)
async def delete_status(
    status_id: str,
    projectId: str | None = Query(None, alias="projectId"),
    current_admin: User = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
):
    """
    Allows Admins to delete custom workflow statuses (positions 4 and 5).
    Default statuses (positions 1-3) cannot be deleted.
    Admin privileges required.
    """
    return await status_handler.delete_status(
        db=db, status_id=status_id, project_id=projectId, current_admin=current_admin
    )
