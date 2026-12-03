import asyncio
import logging
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional, Union
from urllib.parse import quote
from uuid import UUID
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.email import send_invite_email
from app.core.security import (
    hash_password,
    verify_password,
    create_access_token,
    create_refresh_token,
    decode_access_token,
    decode_refresh_token,
    ACCESS_TOKEN_EXPIRE_SECONDS,
    REFRESH_TOKEN_EXPIRE_SECONDS,
)
from app.core.redis import redis_client
from app.exceptions import (
    AppException,
    InvalidCredentialsException,
    AccountNotActiveException,
    InvalidRefreshTokenException,
    EmailAlreadyExistsException,
    UserNotFoundException,
    InvalidInviteTokenException,
    InviteExpiredException,
    UserAlreadyActiveException,
    AdminPrivilegesRequiredException,
)
from app.dao.user_dao import user_dao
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
from app.models.user import User

logger = logging.getLogger("workstream.auth")



def _user_id_key(user_id: str) -> str:
    return f"userid:{user_id}"


def _refresh_token_key(user_id: str) -> str:
    return f"refresh_token:{user_id}"


async def _store_refresh_token(user_id: str, refresh_token: str) -> None:
    """
    Stores exactly two meaningful keys in Redis when a user logs in:
      1. userid:{user_id}        -> user_id (the value is the userid itself for verification)
      2. refresh_token:{user_id} -> active refresh JWT (for token rotation)
    TTL: REFRESH_TOKEN_EXPIRE_SECONDS (7 days)
    """
    try:
        await redis_client.set(_user_id_key(user_id), user_id, ex=REFRESH_TOKEN_EXPIRE_SECONDS)
        await redis_client.set(_refresh_token_key(user_id), refresh_token, ex=REFRESH_TOKEN_EXPIRE_SECONDS)
        logger.debug(
            "Stored Redis login keys: userid:%s=%s and refresh_token:%s (TTL=%ds)",
            user_id,
            user_id,
            user_id,
            REFRESH_TOKEN_EXPIRE_SECONDS,
        )
    except Exception as e:
        logger.warning("Redis write error when storing login session for user_id=%s: %s", user_id, str(e))


async def _get_stored_refresh_token(user_id: str) -> str | None:
    """Returns the currently stored refresh token for a user, or None if not found / logged out."""
    try:
        token = await redis_client.get(_refresh_token_key(user_id))
        if not token:
            token = (
                await redis_client.get(f"refresh_token:user:{user_id}")
                or await redis_client.get(f"refresh:{user_id}")
            )
        return token
    except Exception as e:
        logger.warning("Redis read error when getting refresh token for user_id=%s: %s", user_id, str(e))
        return None


async def _revoke_refresh_token(user_id: Union[UUID, str]) -> None:
    """
    Deletes the Redis entries for the user's active session and refresh token on logout or revocation.
    Without the userid key in Redis, the system decides to walk out the user immediately.
    """
    user_id_str = str(user_id)
    user_key = _refresh_token_key(user_id_str)
    try:
        token = await redis_client.get(user_key)
        if token:
            await redis_client.delete(f"token:{token}")

        keys_to_delete = [
            _user_id_key(user_id_str),
            user_key,
            f"session:user:{user_id_str}",
            f"user:session:{user_id_str}",
            f"refresh_token:user:{user_id_str}",
            f"refresh:{user_id_str}",
        ]
        await redis_client.delete(*keys_to_delete)
        logger.info("Revoked user session keys from Redis for user_id=%s: %s", user_id_str, keys_to_delete)
    except Exception as e:
        logger.warning("Redis delete error when revoking session for user_id=%s: %s", user_id_str, str(e))


# ─────────────────────────────────────────────────────────────────────────────
# AuthService
# ─────────────────────────────────────────────────────────────────────────────

class AuthService:

    async def login(
        self,
        db: AsyncSession,
        payload: UserLoginRequest,
    ) -> TokenResponse:
        user = await user_dao.get_by_email(db, payload.email)
        if not user or not user.hashed_password or not verify_password(payload.password, user.hashed_password):
            raise InvalidCredentialsException()

        if user.status != "active":
            raise AccountNotActiveException()

        token_data = {
            "sub": str(user.id),
            "email": user.email,
            "role": user.role,
        }
        access_token  = create_access_token(token_data)
        refresh_token = create_refresh_token(token_data)

        # Store active refresh token in Redis
        await _store_refresh_token(str(user.id), refresh_token)

        logger.info("User login successful: email=%s, user_id=%s", payload.email, user.id)

        return TokenResponse(
            access_token=access_token,
            refresh_token=refresh_token,
            token_type="bearer",
            access_token_expires_in=ACCESS_TOKEN_EXPIRE_SECONDS,
            refresh_token_expires_in=REFRESH_TOKEN_EXPIRE_SECONDS,
        )

    async def refresh(
        self,
        db: AsyncSession,
        payload: RefreshTokenRequest,
    ) -> TokenResponse:
        # Decode and validate the refresh JWT
        token_payload = decode_refresh_token(payload.refresh_token)
        user_id = token_payload.get("sub")
        if not user_id:
            raise InvalidRefreshTokenException()

        # Verify it still exists in Redis (not revoked / logged out)
        stored = await _get_stored_refresh_token(user_id)
        if not stored or stored != payload.refresh_token:
            logger.warning("Refresh token for user_id=%s not found in Redis or has been revoked", user_id)
            raise InvalidRefreshTokenException()

        user = await user_dao.get_by_id(db, UUID(user_id))
        if not user or user.status != "active":
            raise InvalidRefreshTokenException()

        # Rotate: issue a new token pair, store new refresh token
        token_data = {
            "sub": str(user.id),
            "email": user.email,
            "role": user.role,
        }
        new_access_token  = create_access_token(token_data)
        new_refresh_token = create_refresh_token(token_data)

        await _store_refresh_token(str(user.id), new_refresh_token)

        logger.info("Token refresh successful for user_id=%s", user.id)

        return TokenResponse(
            access_token=new_access_token,
            refresh_token=new_refresh_token,
            token_type="bearer",
            access_token_expires_in=ACCESS_TOKEN_EXPIRE_SECONDS,
            refresh_token_expires_in=REFRESH_TOKEN_EXPIRE_SECONDS,
        )

    async def logout(
        self,
        user_id: Union[UUID, str],
    ) -> MessageResponse:
        """
        Logs out the caller and explicitly deletes their refresh token and userid key from Redis.
        The access token and user identity were already validated by token_validator at the router level.
        """
        await _revoke_refresh_token(user_id)
        logger.info("User %s logged out and session revoked from Redis", user_id)
        return MessageResponse(
            success=True,
            message="User logged out successfully.",
        )

    async def register(
        self,
        db: AsyncSession,
        payload: UserRegisterRequest,
    ) -> UserRegisterResponse:
        clean_email = str(payload.email).strip().lower()
        existing_user = await user_dao.get_by_email(db, clean_email, include_deleted=True)
        if existing_user:
            if existing_user.is_deleted:
                # Reactivate previously soft-deleted account with new registration credentials
                hashed = hash_password(payload.password)
                existing_user.name = payload.name.strip()
                existing_user.hashed_password = hashed
                existing_user.role = "member"
                existing_user.status = "active"
                existing_user.is_deleted = False
                await db.commit()
                await db.refresh(existing_user)
                try:
                    await redis_client.delete("cache:users:list")
                except Exception as e:
                    logger.warning("Redis error clearing user cache on register: %s", str(e))
                logger.info("Reactivated previously deleted user on register: email=%s, user_id=%s", existing_user.email, existing_user.id)
                return UserRegisterResponse(
                    success=True,
                    message="Account created successfully.",
                    email=existing_user.email,
                    name=existing_user.name,
                    role=existing_user.role,
                )
            raise EmailAlreadyExistsException()

        hashed = hash_password(payload.password)
        user = await user_dao.create(db, {
            "name": payload.name.strip(),
            "email": clean_email,
            "hashed_password": hashed,
            "role": "member",
            "status": "active",
        })

        # Invalidate member directory cache if present
        try:
            await redis_client.delete("cache:users:list")
        except Exception as e:
            logger.warning("Redis error clearing user cache on register: %s", str(e))

        logger.info("New user registered: email=%s, user_id=%s", user.email, user.id)

        return UserRegisterResponse(
            success=True,
            message="Account created successfully.",
            email=user.email,
            name=user.name,
            role=user.role,
        )

    async def get_me(
        self,
        db: AsyncSession,
        user_id: UUID,
    ) -> UserResponse:
        logger.debug("Querying user_dao for user_id=%s", user_id)
        user = await user_dao.get_by_id(db, user_id)
        if not user or user.status != "active":
            raise UserNotFoundException("User not found or account is inactive.")
        return UserResponse.model_validate(user)

    async def validate_invite(
        self,
        db: AsyncSession,
        token: Optional[str] = None,
        email: Optional[str] = None,
    ) -> InviteValidateResponse:
        identifier = token or email
        if not identifier:
            raise InvalidInviteTokenException("Email or invite token is required.")

        user = await user_dao.get_by_invite_token_or_email(db, identifier)
        if not user:
            raise InvalidInviteTokenException("No pending invitation found for this token.")

        if user.status != "pending":
            raise UserAlreadyActiveException("User account is already active.")

        if user.invite_expires_at and user.invite_expires_at < datetime.now(timezone.utc):
            raise InviteExpiredException("This invitation link has expired. Please request a new invite.")

        return InviteValidateResponse(
            valid=True,
            user={
                "id": str(user.id),
                "name": user.name,
                "email": user.email,
                "role": user.role,
            },
        )

    async def accept_invite(
        self,
        db: AsyncSession,
        payload: InviteAcceptRequest,
    ) -> InviteAcceptResponse:
        identifier = payload.token or (str(payload.email) if payload.email else None)
        if not identifier:
            raise InvalidInviteTokenException("Email or invite token is required.")

        user = await user_dao.get_by_invite_token_or_email(db, identifier)
        if not user:
            raise InvalidInviteTokenException("No pending invitation found for this token.")

        if user.status != "pending":
            raise UserAlreadyActiveException("User account is already active.")

        if user.invite_expires_at and user.invite_expires_at < datetime.now(timezone.utc):
            raise InviteExpiredException("This invitation link has expired. Please contact your administrator.")

        # Hash new password and activate user
        hashed = hash_password(payload.password)
        updated_user = await user_dao.update(db, user, {
            "hashed_password": hashed,
            "status": "active",
            "invite_token": None,
            "invite_expires_at": None,
        })

        # Invalidate member directory cache
        try:
            await redis_client.delete("cache:users:list")
        except Exception as e:
            logger.warning("Redis error clearing user cache on invite accept: %s", str(e))

        logger.info("Account activated via invite: email=%s, user_id=%s", updated_user.email, updated_user.id)

        return InviteAcceptResponse(
            success=True,
            message="Account activated successfully! You can now log in.",
            user={
                "id": str(updated_user.id),
                "name": updated_user.name,
                "email": updated_user.email,
                "role": updated_user.role,
            },
        )

    async def invite_user(
        self,
        db: AsyncSession,
        payload: UserInviteRequest,
        inviter: User,
    ) -> UserResponse:
        """
        Invites a new user with 48h expiring token and sends email via Brevo SMTP.
        """
        if inviter.role != "admin":
            raise AdminPrivilegesRequiredException("Admin privileges required to invite new users.")

        clean_email = str(payload.email).strip().lower()
        clean_name = payload.name.strip()

        # Check existing user
        existing = await user_dao.get_by_email(db, clean_email, include_deleted=True)
        if existing:
            if existing.is_deleted:
                # Re-activate and dispatch fresh invitation to previously deleted account
                invite_token = secrets.token_hex(32)
                invite_expires_at = datetime.now(timezone.utc) + timedelta(hours=48)
                existing.name = clean_name
                existing.role = "member"
                existing.status = "pending"
                existing.invite_token = invite_token
                existing.invite_expires_at = invite_expires_at
                existing.is_deleted = False
                await db.commit()
                await db.refresh(existing)
                try:
                    await redis_client.delete("cache:users:list")
                except Exception as e:
                    logger.warning("Redis error clearing user cache: %s", str(e))
                clean_app_url = settings.APP_URL.rstrip("/")
                invite_url = (
                    f"{clean_app_url}/auth/accept-invite?token={invite_token}"
                )
                inviter_name = inviter.name or "Admin"
                asyncio.create_task(
                    send_invite_email(clean_email, clean_name, invite_url, inviter_name)
                )
                return UserResponse.model_validate(existing)
            elif existing.status == "active":
                raise UserAlreadyActiveException("User is already an active member of this workspace.")
            raise AppException(
                400,
                "User already has a pending invitation. Use resend-invite instead.",
                "INVITE_ALREADY_SENT",
            )

        # Setup token & expiration for pending invited member (NO password stored during invite!)
        invite_token = secrets.token_hex(32)
        invite_expires_at = datetime.now(timezone.utc) + timedelta(hours=48)
        avatar = f"https://api.dicebear.com/7.x/avataaars/svg?seed={quote(clean_name)}"

        user = await user_dao.create(
            db,
            {
                "name": clean_name,
                "email": clean_email,
                "hashed_password": None,  # No password stored during invite
                "role": "member",
                "status": "pending",
                "invite_token": invite_token,
                "invite_expires_at": invite_expires_at,
                "avatar": avatar,
            },
        )

        # Invalidate Redis users directory cache
        try:
            await redis_client.delete("cache:users:list")
        except Exception as e:
            logger.warning("Redis error clearing user cache: %s", str(e))

        # Dispatch invitation email
        clean_app_url = settings.APP_URL.rstrip("/")
        invite_url = (
            f"{clean_app_url}/auth/accept-invite?token={invite_token}"
        )
        inviter_name = inviter.name or "Admin"
        asyncio.create_task(
            send_invite_email(clean_email, clean_name, invite_url, inviter_name)
        )

        return UserResponse.model_validate(user)

    async def resend_invite(
        self,
        db: AsyncSession,
        payload: UserResendInviteRequest,
        inviter: User,
    ) -> MessageResponse:
        """
        Resends an invitation email with a freshly generated 48h token to a pending user.
        """
        if inviter.role != "admin":
            raise AdminPrivilegesRequiredException("Admin privileges required.")

        user = None
        if payload.id:
            try:
                user = await user_dao.get_by_id(db, UUID(str(payload.id)))
            except Exception:
                pass
        elif payload.email:
            user = await user_dao.get_by_email(db, str(payload.email).strip().lower())

        if not user:
            raise UserNotFoundException("User not found with this email.")

        if user.status == "active":
            raise UserAlreadyActiveException("User has already activated their account.")

        invite_token = secrets.token_hex(32)
        invite_expires_at = datetime.now(timezone.utc) + timedelta(hours=48)

        await user_dao.update(
            db,
            user,
            {
                "invite_token": invite_token,
                "invite_expires_at": invite_expires_at,
                "status": "pending",
            },
        )

        # Invalidate Redis cache
        try:
            await redis_client.delete("cache:users:list")
        except Exception as e:
            logger.warning("Redis error clearing user cache: %s", str(e))

        clean_app_url = settings.APP_URL.rstrip("/")
        invite_url = (
            f"{clean_app_url}/auth/accept-invite?token={invite_token}"
        )
        inviter_name = inviter.name or "Admin"
        asyncio.create_task(
            send_invite_email(user.email, user.name, invite_url, inviter_name)
        )

        return MessageResponse(
            success=True,
            message=f"Invitation email resent successfully to {user.email}.",
        )


auth_service = AuthService()
