import logging
from typing import Optional
from uuid import UUID
from fastapi import Depends, Header
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.redis import redis_client
from app.core.security import decode_access_token
from app.dao.user_dao import user_dao
from app.models.user import User
from app.exceptions import (
    InvalidTokenException,
    AdminPrivilegesRequiredException,
    AccountNotActiveException,
    UserNotFoundException,
)

logger = logging.getLogger("workstream.deps")

# OAuth2 scheme configured for OpenAPI / Swagger UI Authorize modal
oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl=f"{settings.API_V1_STR}/auth/login/oauth",
    auto_error=False,
)


async def token_validator(
    token: Optional[str] = Depends(oauth2_scheme),
    authorization: Optional[str] = Header(None, alias="Authorization"),
    db: AsyncSession = Depends(get_db),
) -> User:
    """
    FastAPI token validator & authentication dependency.
    Accepts raw token directly (without 'Bearer') or with 'Bearer <token>'.
    Validates token format, JWT signature, and resolves the active User from PostgreSQL.
    """
    raw_token = token or authorization
    if not raw_token:
        logger.warning("Rejected unauthenticated request: missing Authorization header")
        raise InvalidTokenException("Missing or invalid Authorization header.")

    # Clean token: remove 'Bearer ' prefix if present, and trim whitespace/quotes
    clean_token = raw_token.strip()
    if clean_token.lower().startswith("bearer "):
        clean_token = clean_token[7:].strip()
    clean_token = clean_token.strip("\"'<> \t\r\n")

    if not clean_token:
        raise InvalidTokenException("Missing or invalid Authorization header.")

    # 1. Decode & verify JWT signature and expiry
    payload = decode_access_token(clean_token)

    # 2. Verify token type is 'access'
    token_type = payload.get("type")
    if token_type != "access":
        logger.warning("Rejected token: type is '%s' (expected 'access')", token_type)
        raise InvalidTokenException(
            "Token is not an access token. Ensure you are sending the access_token, not refresh_token."
        )

    # 3. Extract subject (user ID)
    user_id_str = payload.get("sub")
    if not user_id_str:
        logger.warning("Rejected token: missing 'sub' claim")
        raise InvalidTokenException("Token missing subject identifier.")

    try:
        user_uuid = UUID(user_id_str)
    except (ValueError, TypeError) as e:
        logger.warning("Rejected token: malformed UUID '%s'", user_id_str)
        raise InvalidTokenException("Token subject is not a valid UUID.") from e

    # 5. Check Redis: Active user session key by user_id
    # Based on the absence of this key in Redis, the system decides to walk out the user.
    try:
        session_active = (
            await redis_client.get(f"userid:{user_id_str}")
            or await redis_client.get(f"refresh_token:{user_id_str}")
            or await redis_client.get(f"session:user:{user_id_str}")
            or await redis_client.get(f"user:session:{user_id_str}")
            or await redis_client.get(f"refresh_token:user:{user_id_str}")
            or await redis_client.get(f"refresh:{user_id_str}")
        )
        if not session_active:
            logger.warning(
                "Rejected request: user_id '%s' has no active session key in Redis (user logged out / walked out)",
                user_id_str,
            )
            raise InvalidTokenException("User session has ended or user has logged out. Please log in again.")
    except InvalidTokenException:
        raise
    except Exception as e:
        logger.warning("Redis error checking active session for user_id=%s: %s", user_id_str, str(e))

    # 6. Retrieve user from PostgreSQL
    user = await user_dao.get_by_id(db, user_uuid)
    if not user or user.is_deleted:
        logger.warning("Rejected token: user UUID '%s' not found or soft-deleted", user_uuid)
        raise UserNotFoundException("User account not found.")

    if user.status != "active":
        logger.warning("Rejected token: user '%s' status is '%s'", user.email, user.status)
        raise AccountNotActiveException("User account is not active.")

    return user


# Backward-compatible alias for existing endpoints
get_current_user = token_validator


def require_role(*allowed_roles: str):
    """
    Role-based access control dependency factory.
    Verifies that the authenticated user has one of the allowed roles.
    Raises AdminPrivilegesRequiredException if unauthorized.
    """
    async def role_checker(user: User = Depends(token_validator)) -> User:
        if user.role not in allowed_roles:
            logger.warning(
                "Access denied for user %s (role='%s'): required role in %s",
                user.id,
                user.role,
                allowed_roles,
            )
            raise AdminPrivilegesRequiredException()
        return user

    return role_checker


# Convenient role dependencies
get_current_admin = require_role("admin")
