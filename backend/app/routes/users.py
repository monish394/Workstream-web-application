from typing import List, Union
from uuid import UUID
from fastapi import APIRouter, Depends, status
from fastapi import Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user, require_role
from app.models.user import User
from app.handlers.user_handler import user_handler
from app.schemas.user import (
    UserResponse,
    PaginatedUserResponse,
    UserUpdateRequest,
    UserInviteRequest,
    UserResendInviteRequest,
)
from app.schemas.auth import MessageResponse

router = APIRouter(prefix="/users", tags=["Users"])


@router.get(
    "",
    response_model=PaginatedUserResponse,
    status_code=status.HTTP_200_OK,
    summary="List a page of active members and users in the workspace (Admin only)",
)
async def get_all_users(
    current_admin: User = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
    is_deleted: bool = Query(False, alias="isDeleted"),
    limit: int = Query(5, ge=1, le=100),
    offset: int = Query(0, ge=0),
    role: str | None = Query(None),
    search: str | None = Query(None, min_length=1, max_length=150),
):
    return await user_handler.get_all_users(
        db,
        is_deleted=is_deleted,
        limit=limit,
        offset=offset,
        role=role,
        search=search,
    )


@router.get(
    "/{user_id}",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Get user profile by user ID or email",
)
async def get_user_by_id(
    user_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await user_handler.get_user_by_id(db, user_id)


@router.patch(
    "/{user_id}",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Update user details, password, or role (self or admin)",
)
async def update_user(
    user_id: str,
    payload: UserUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await user_handler.update_user(db, user_id, payload, current_user)


@router.delete(
    "/{user_id}",
    response_model=MessageResponse,
    status_code=status.HTTP_200_OK,
    summary="Delete / deactivate user account (Admin only)",
)
async def delete_user(
    user_id: str,
    permanent: bool = Query(
        False,
        description="Permanently remove a previously soft-deleted user (admin only)",
    ),
    current_admin: User = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
):
    return await user_handler.delete_user(
        db,
        user_id,
        current_admin,
        permanent=permanent,
    )


@router.post(
    "/invite",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Invite a new user via email (Admin only)",
)
@router.post(
    "",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    include_in_schema=False,
)
async def invite_user(
    payload: UserInviteRequest,
    current_admin: User = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
):
    return await user_handler.invite_user(db, payload, current_admin)


@router.post(
    "/resend-invite",
    response_model=MessageResponse,
    status_code=status.HTTP_200_OK,
    summary="Resend invitation email to a pending user (Admin only)",
)
async def resend_invite(
    payload: UserResendInviteRequest,
    current_admin: User = Depends(require_role("admin")),
    db: AsyncSession = Depends(get_db),
):
    return await user_handler.resend_invite(db, payload, current_admin)
