from typing import Any, Dict, Optional
from app.exceptions.base import AppException

class StatusNotFoundException(AppException):
    def __init__(self, message: str = "Task status not found.", details: Optional[Dict[str, Any]] = None):
        super().__init__(404, message, "STATUS_NOT_FOUND", details)

class MaxStatusLimitReachedException(AppException):
    def __init__(
        self,
        message: str = "Maximum limit of 5 task statuses reached. Delete an existing status to add a new one.",
        details: Optional[Dict[str, Any]] = None,
    ):
        super().__init__(400, message, "MAX_STATUS_LIMIT_REACHED", details)

class StatusSlugExistsException(AppException):
    def __init__(self, message: str = "A status with this slug already exists.", details: Optional[Dict[str, Any]] = None):
        super().__init__(409, message, "STATUS_SLUG_EXISTS", details)

class ProjectIdRequiredException(AppException):
    def __init__(
        self,
        message: str = "A project is required to create a custom status.",
        details: Optional[Dict[str, Any]] = None,
    ):
        super().__init__(400, message, "PROJECT_ID_REQUIRED", details)


class ReservedStatusException(AppException):
    def __init__(
        self,
        message: str = "The In Review status is no longer available; In Progress is the default review workflow status.",
        details: Optional[Dict[str, Any]] = None,
    ):
        super().__init__(400, message, "RESERVED_STATUS_NOT_AVAILABLE", details)


class DefaultStatusCannotBeDeletedException(AppException):
    def __init__(self, message: str = "Default workflow statuses cannot be deleted.", details: Optional[Dict[str, Any]] = None):
        super().__init__(400, message, "DEFAULT_STATUS_CANNOT_BE_DELETED", details)
