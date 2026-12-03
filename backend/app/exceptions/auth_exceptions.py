from typing import Any, Dict, Optional
from app.exceptions.base import AppException

class InvalidCredentialsException(AppException):
    def __init__(self, message: str = "Incorrect email or password.", details: Optional[Dict[str, Any]] = None):
        super().__init__(401, message, "INVALID_CREDENTIALS", details)

class AccountNotActiveException(AppException):
    def __init__(self, message: str = "Account is pending invitation acceptance.", details: Optional[Dict[str, Any]] = None):
        super().__init__(403, message, "ACCOUNT_NOT_ACTIVE", details)

class InvalidRefreshTokenException(AppException):
    def __init__(self, message: str = "Refresh token is invalid or has been revoked.", details: Optional[Dict[str, Any]] = None):
        super().__init__(401, message, "INVALID_REFRESH_TOKEN", details)

class InvalidTokenException(AppException):
    def __init__(self, message: str = "Invalid or expired access token.", details: Optional[Dict[str, Any]] = None):
        super().__init__(401, message, "INVALID_TOKEN", details)

class TokenExpiredException(AppException):
    def __init__(self, message: str = "Session token has expired. Please refresh token.", details: Optional[Dict[str, Any]] = None):
        super().__init__(401, message, "TOKEN_EXPIRED", details)

class AdminPrivilegesRequiredException(AppException):
    def __init__(self, message: str = "Admin privileges required.", details: Optional[Dict[str, Any]] = None):
        super().__init__(403, message, "ADMIN_REQUIRED", details)

class PermissionDeniedException(AppException):
    def __init__(self, message: str = "You do not have permission to perform this action.", details: Optional[Dict[str, Any]] = None):
        super().__init__(403, message, "FORBIDDEN", details)

class InviteExpiredException(AppException):
    def __init__(self, message: str = "Invitation token has expired.", details: Optional[Dict[str, Any]] = None):
        super().__init__(410, message, "INVITE_EXPIRED", details)

class InvalidInviteTokenException(AppException):
    def __init__(self, message: str = "Invalid invitation token.", details: Optional[Dict[str, Any]] = None):
        super().__init__(404, message, "INVALID_INVITE_TOKEN", details)

class UserAlreadyActiveException(AppException):
    def __init__(self, message: str = "User account is already active.", details: Optional[Dict[str, Any]] = None):
        super().__init__(400, message, "USER_ALREADY_ACTIVE", details)

class IncorrectPasswordException(AppException):
    def __init__(self, message: str = "Current password does not match.", details: Optional[Dict[str, Any]] = None):
        super().__init__(400, message, "INCORRECT_PASSWORD", details)
