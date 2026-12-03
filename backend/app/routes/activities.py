from typing import List, Optional
from uuid import UUID
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user
from app.handlers.activity_handler import activity_handler
from app.models.user import User
from app.schemas.activity import ActivityResponse
from app.schemas.auth import MessageResponse

router = APIRouter(prefix="/activities", tags=["Activities"])


@router.get(
    "",
    response_model=List[ActivityResponse],
    status_code=status.HTTP_200_OK,
    summary="Retrieve personal notification feed",
)
async def get_activities(
    unread_only: bool = Query(False, alias="unread_only", description="Filter for unread notifications only"),
    unread_only_camel: Optional[bool] = Query(None, alias="unreadOnly", include_in_schema=False),
    user_id: Optional[UUID] = Query(None, alias="user_id", description="Admin filter for a specific member"),
    user_id_camel: Optional[UUID] = Query(None, alias="userId", include_in_schema=False),
    all_workspace: bool = Query(False, alias="all_workspace", description="Admin filter for workspace-wide feed"),
    all_workspace_camel: Optional[bool] = Query(None, alias="allWorkspace", include_in_schema=False),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Retrieves the authenticated user's personal notification feed.
    - Members strictly receive their personal notifications.
    - Admins can optionally inspect specific users or view the full workspace feed.
    """
    effective_unread = unread_only or bool(unread_only_camel)
    effective_user_id = user_id or user_id_camel
    effective_all_workspace = all_workspace or bool(all_workspace_camel)

    # For admins requesting activities without a target user filter, retrieve full workspace activity feed
    if current_user.role == "admin" and effective_user_id is None:
        effective_all_workspace = True

    return await activity_handler.get_activities(
        db=db,
        current_user=current_user,
        unread_only=effective_unread,
        user_id=effective_user_id,
        all_workspace=effective_all_workspace,
    )


@router.patch(
    "",
    response_model=MessageResponse,
    status_code=status.HTTP_200_OK,
    summary="Mark notifications as read (Frontend alias)",
    include_in_schema=False,
)
@router.patch(
    "/read",
    response_model=MessageResponse,
    status_code=status.HTTP_200_OK,
    summary="Mark notifications as read",
)
async def mark_activities_read(
    activity_id: Optional[UUID] = Query(None, alias="activity_id", description="Mark a specific notification as read"),
    activity_id_camel: Optional[UUID] = Query(None, alias="activityId", include_in_schema=False),
    id_param: Optional[UUID] = Query(None, alias="id", include_in_schema=False),
    all_param: bool = Query(False, alias="all", description="Mark all notifications for current user as read"),
    all_read: Optional[bool] = Query(None, alias="all_read", include_in_schema=False),
    mark_all_read: Optional[bool] = Query(None, alias="markAllRead", include_in_schema=False),
    body: Optional[dict] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Marks a single notification or all notifications for current user as read.
    Supports both query parameters and JSON body payload.
    """
    body_id = None
    body_all = False
    if body and isinstance(body, dict):
        raw_id = body.get("id") or body.get("activityId") or body.get("activity_id")
        if raw_id:
            try:
                body_id = UUID(str(raw_id))
            except Exception:
                pass
        body_all = bool(body.get("markAllRead") or body.get("all") or body.get("all_read"))

    effective_id = activity_id or activity_id_camel or id_param or body_id
    effective_all = all_param or bool(all_read) or bool(mark_all_read) or body_all

    # If neither specific id nor all is explicitly true, default to marking all as read if no ID provided
    if effective_id is None and not effective_all:
        effective_all = True

    return await activity_handler.mark_as_read(
        db=db,
        current_user=current_user,
        activity_id=effective_id,
        all_read=effective_all,
    )
