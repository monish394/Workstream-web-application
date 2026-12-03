from typing import Optional, Union
from uuid import UUID
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User
from app.services.auth_service import auth_service
from app.schemas.auth import (
    UserLoginRequest,
    RefreshTokenRequest,
    UserLogoutRequest,
    UserRegisterRequest,
    TokenResponse,
    MessageResponse,
    UserRegisterResponse,
    InviteAcceptRequest,
    InviteValidateResponse,
    InviteAcceptResponse,
)
from app.schemas.user import (
    UserInviteRequest,
    UserResendInviteRequest,
    UserResponse,
)


class AuthHandler:

    async def login(
        self,
        payload: UserLoginRequest,
        db: AsyncSession,
    ) -> TokenResponse:
        return await auth_service.login(db, payload)

    async def refresh(
        self,
        payload: RefreshTokenRequest,
        db: AsyncSession,
    ) -> TokenResponse:
        return await auth_service.refresh(db, payload)

    async def logout(
        self,
        user_id_or_payload: Union[UUID, str, UserLogoutRequest],
    ) -> MessageResponse:
        return await auth_service.logout(user_id_or_payload)

    async def register(
        self,
        payload: UserRegisterRequest,
        db: AsyncSession,
    ) -> UserRegisterResponse:
        return await auth_service.register(db, payload)

    async def get_me(
        self,
        db: AsyncSession,
        user_id: UUID,
    ) -> UserResponse:
        return await auth_service.get_me(db, user_id)

    async def validate_invite(
        self,
        db: AsyncSession,
        token: Optional[str] = None,
        email: Optional[str] = None,
    ) -> InviteValidateResponse:
        return await auth_service.validate_invite(db, token=token, email=email)

    async def accept_invite(
        self,
        db: AsyncSession,
        payload: InviteAcceptRequest,
    ) -> InviteAcceptResponse:
        return await auth_service.accept_invite(db, payload)

    async def invite_user(
        self,
        db: AsyncSession,
        payload: UserInviteRequest,
        inviter: User,
    ) -> UserResponse:
        return await auth_service.invite_user(db, payload, inviter)

    async def resend_invite(
        self,
        db: AsyncSession,
        payload: UserResendInviteRequest,
        inviter: User,
    ) -> MessageResponse:
        return await auth_service.resend_invite(db, payload, inviter)


auth_handler = AuthHandler()
