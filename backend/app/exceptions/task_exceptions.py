from typing import Any, Dict, Optional
from app.exceptions.base import AppException


class TaskNotFoundException(AppException):
    def __init__(self, message: str = "Task not found.", details: Optional[Dict[str, Any]] = None):
        super().__init__(404, message, "TASK_NOT_FOUND", details)


class TaskTitleAlreadyExistsException(AppException):
    def __init__(self, message: str = "A task with this title already exists in this project.", details: Optional[Dict[str, Any]] = None):
        super().__init__(409, message, "TASK_TITLE_EXISTS", details)


# Aliases for convenience
DuplicateTaskTitleException = TaskTitleAlreadyExistsException
DuplicateTaskNameException = TaskTitleAlreadyExistsException
TaskNameAlreadyExistsException = TaskTitleAlreadyExistsException


class AssigneeNotFoundException(AppException):
    def __init__(self, message: str = "Assignee user ID does not exist.", details: Optional[Dict[str, Any]] = None):
        super().__init__(404, message, "ASSIGNEE_NOT_FOUND", details)


class AssigneeNotInProjectException(AppException):
    def __init__(self, message: str = "Assignee must be an assigned member of this project.", details: Optional[Dict[str, Any]] = None):
        super().__init__(400, message, "ASSIGNEE_NOT_IN_PROJECT", details)


class CommentNotFoundException(AppException):
    def __init__(self, message: str = "Comment not found.", details: Optional[Dict[str, Any]] = None):
        super().__init__(404, message, "COMMENT_NOT_FOUND", details)


class EmptyCommentException(AppException):
    def __init__(self, message: str = "Comment content cannot be empty.", details: Optional[Dict[str, Any]] = None):
        super().__init__(422, message, "EMPTY_COMMENT", details)


class UnauthorizedCommentDeletionException(AppException):
    def __init__(self, message: str = "You do not have permission to delete this comment.", details: Optional[Dict[str, Any]] = None):
        super().__init__(403, message, "UNAUTHORIZED_COMMENT_DELETION", details)


class ActivityNotFoundException(AppException):
    def __init__(self, message: str = "Activity not found.", details: Optional[Dict[str, Any]] = None):
        super().__init__(404, message, "ACTIVITY_NOT_FOUND", details)


