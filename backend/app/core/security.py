from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional, Union
from uuid import UUID
import jwt
from passlib.context import CryptContext

from app.core.config import settings
from app.exceptions import InvalidTokenException, TokenExpiredException

# Password hashing context using passlib bcrypt
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

ALGORITHM = settings.token_algorithm
ACCESS_TOKEN_EXPIRE_SECONDS: int = settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
REFRESH_TOKEN_EXPIRE_SECONDS: int = settings.refresh_token_expire_days * 86400


def hash_password(password: str) -> str:
    """Hashes a plain-text password using passlib bcrypt."""
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verifies a plain-text password against a bcrypt hash, with legacy fallback."""
    try:
        return pwd_context.verify(plain_password, hashed_password)
    except Exception:
        return plain_password == hashed_password


def create_access_token(
    user_id_or_data: Union[UUID, str, Dict[str, Any]],
    role: Optional[str] = None,
    expires_delta: Optional[timedelta] = None,
) -> str:
    """
    Creates a short-lived JWT access token for API authorization.
    Accepts either (user_id, role) directly or a data dictionary payload.
    """
    now = datetime.now(timezone.utc)
    expire = now + (
        expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )

    if isinstance(user_id_or_data, dict):
        payload: Dict[str, Any] = user_id_or_data.copy()
        payload.setdefault("type", "access")
        payload.setdefault("iat", now)
        payload["exp"] = expire
    else:
        payload = {
            "sub": str(user_id_or_data),
            "role": role or "member",
            "type": "access",
            "iat": now,
            "exp": expire,
        }

    return jwt.encode(
        payload,
        settings.token_secret_key,
        algorithm=settings.token_algorithm,
    )


def create_refresh_token(
    user_id_or_data: Union[UUID, str, Dict[str, Any]],
    role: Optional[str] = None,
    expires_delta: Optional[timedelta] = None,
) -> str:
    """
    Creates a long-lived JWT refresh token for renewing access tokens.
    Accepts either (user_id, role) directly or a data dictionary payload.
    """
    now = datetime.now(timezone.utc)
    expire = now + (
        expires_delta or timedelta(days=settings.refresh_token_expire_days)
    )

    if isinstance(user_id_or_data, dict):
        payload: Dict[str, Any] = user_id_or_data.copy()
        payload["type"] = "refresh"
        payload.setdefault("iat", now)
        payload["exp"] = expire
    else:
        payload = {
            "sub": str(user_id_or_data),
            "role": role or "member",
            "type": "refresh",
            "iat": now,
            "exp": expire,
        }

    return jwt.encode(
        payload,
        settings.token_secret_key,
        algorithm=settings.token_algorithm,
    )


def decode_token(token: str) -> Dict[str, Any]:
    """
    Decodes and verifies a JWT token.
    Raises TokenExpiredException if expired, or InvalidTokenException if malformed.
    """
    try:
        payload = jwt.decode(
            token,
            settings.token_secret_key,
            algorithms=[settings.token_algorithm],
        )
        return payload
    except jwt.ExpiredSignatureError as e:
        raise TokenExpiredException() from e
    except jwt.PyJWTError as e:
        raise InvalidTokenException() from e


decode_access_token = decode_token


def decode_refresh_token(token: str) -> Dict[str, Any]:
    """
    Decodes and verifies a refresh token, validating that type is 'refresh'.
    """
    payload = decode_token(token)
    if payload.get("type") != "refresh":
        raise InvalidTokenException("Invalid token type. Expected refresh token.")
    return payload
