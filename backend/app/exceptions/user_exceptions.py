from typing import Any, Dict, Optional
from app.exceptions.base import AppException

class UserNotFoundException(AppException):
    def __init__(self, message: str = "User not found.", details: Optional[Dict[str, Any]] = None):
        super().__init__(404, message, "USER_NOT_FOUND", details)

class EmailAlreadyExistsException(AppException):
    def __init__(self, message: str = "An account with this email address already exists.", details: Optional[Dict[str, Any]] = None):
        super().__init__(409, message, "EMAIL_EXISTS", details)
