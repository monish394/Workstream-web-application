from typing import List, Union
from uuid import UUID
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User
from app.schemas.user import (
    PaginatedUserResponse,
    UserResponse,
    UserUpdateRequest,
    UserInviteRequest,
    UserResendInviteRequest,
)
from app.schemas.auth import MessageResponse
from app.services.user_service import user_service


class UserHandler:
    async def get_all_users(
        self,
        db: AsyncSession,
        is_deleted: bool = False,
        limit: int = 5,
        offset: int = 0,
        role: str | None = None,
        search: str | None = None,
    ) -> PaginatedUserResponse:
        return await user_service.get_all_users(
            db,
            is_deleted=is_deleted,
            limit=limit,
            offset=offset,
            role=role,
            search=search,
        )

    async def get_user_by_id(self, db: AsyncSession, user_id: Union[str, UUID]) -> UserResponse:
        return await user_service.get_user_by_id(db, user_id)

    async def update_user(
        self,
        db: AsyncSession,
        user_id: Union[str, UUID],
        payload: UserUpdateRequest,
        current_user: User,
    ) -> UserResponse:
        return await user_service.update_user(db, user_id, payload, current_user)

    async def delete_user(
        self,
        db: AsyncSession,
        user_id: Union[str, UUID],
        current_admin: User,
        permanent: bool = False,
    ) -> MessageResponse:
        return await user_service.delete_user(
            db, user_id, current_admin, permanent=permanent
        )

    async def invite_user(
        self,
        db: AsyncSession,
        payload: UserInviteRequest,
        current_admin: User,
    ) -> UserResponse:
        return await user_service.invite_user(db, payload, current_admin)

    async def resend_invite(
        self,
        db: AsyncSession,
        payload: UserResendInviteRequest,
        current_admin: User,
    ) -> MessageResponse:
        return await user_service.resend_invite(db, payload, current_admin)


user_handler = UserHandler()
