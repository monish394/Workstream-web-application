from app.exceptions.base import AppException, app_exception_handler
from app.exceptions.auth_exceptions import (
    InvalidCredentialsException,
    AccountNotActiveException,
    InvalidRefreshTokenException,
    InvalidTokenException,
    TokenExpiredException,
    AdminPrivilegesRequiredException,
    PermissionDeniedException,
    InviteExpiredException,
    InvalidInviteTokenException,
    UserAlreadyActiveException,
    IncorrectPasswordException,
)
from app.exceptions.user_exceptions import (
    UserNotFoundException,
    EmailAlreadyExistsException,
)
from app.exceptions.project_exceptions import (
    ProjectNotFoundException,
    ProjectNameAlreadyExistsException,
    DuplicateProjectNameException,
    CollaboratorHasActiveTasksException,
    CollaboratorNotFoundException,
)
from app.exceptions.status_exceptions import (
    StatusNotFoundException,
    MaxStatusLimitReachedException,
    StatusSlugExistsException,
    ReservedStatusException,
    DefaultStatusCannotBeDeletedException,
)
from app.exceptions.task_exceptions import (
    TaskNotFoundException,
    TaskTitleAlreadyExistsException,
    DuplicateTaskTitleException,
    DuplicateTaskNameException,
    TaskNameAlreadyExistsException,
    AssigneeNotFoundException,
    AssigneeNotInProjectException,
    CommentNotFoundException,
    EmptyCommentException,
    UnauthorizedCommentDeletionException,
    ActivityNotFoundException,
)

__all__ = [
    "AppException",
    "app_exception_handler",
    # Auth
    "InvalidCredentialsException",
    "AccountNotActiveException",
    "InvalidRefreshTokenException",
    "InvalidTokenException",
    "TokenExpiredException",
    "AdminPrivilegesRequiredException",
    "PermissionDeniedException",
    "InviteExpiredException",
    "InvalidInviteTokenException",
    "UserAlreadyActiveException",
    "IncorrectPasswordException",
    # User
    "UserNotFoundException",
    "EmailAlreadyExistsException",
    # Project
    "ProjectNotFoundException",
    "ProjectNameAlreadyExistsException",
    "DuplicateProjectNameException",
    "CollaboratorHasActiveTasksException",
    "CollaboratorNotFoundException",
    # Status
    "StatusNotFoundException",
    "MaxStatusLimitReachedException",
    "StatusSlugExistsException",
    "DefaultStatusCannotBeDeletedException",
    # Task & Comment
    "TaskNotFoundException",
    "TaskTitleAlreadyExistsException",
    "DuplicateTaskTitleException",
    "DuplicateTaskNameException",
    "TaskNameAlreadyExistsException",
    "AssigneeNotFoundException",
    "AssigneeNotInProjectException",
    "CommentNotFoundException",
    "EmptyCommentException",
    "UnauthorizedCommentDeletionException",
    "ActivityNotFoundException",
]
