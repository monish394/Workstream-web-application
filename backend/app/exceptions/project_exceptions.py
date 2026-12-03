from typing import Any, Dict, Optional
from app.exceptions.base import AppException


class ProjectNotFoundException(AppException):
    def __init__(self, message: str = "Project not found.", details: Optional[Dict[str, Any]] = None):
        super().__init__(404, message, "PROJECT_NOT_FOUND", details)


class ProjectNameAlreadyExistsException(AppException):
    def __init__(self, message: str = "A project with this name already exists.", details: Optional[Dict[str, Any]] = None):
        super().__init__(409, message, "PROJECT_NAME_EXISTS", details)


# Alias for convenience
DuplicateProjectNameException = ProjectNameAlreadyExistsException


class CollaboratorHasActiveTasksException(AppException):
    def __init__(self, message: str = "Cannot remove collaborator with active assigned tasks.", details: Optional[Dict[str, Any]] = None):
        super().__init__(400, message, "COLLABORATOR_HAS_ACTIVE_TASKS", details)


class CollaboratorNotFoundException(AppException):
    def __init__(self, message: str = "One or more assigned collaborators not found.", details: Optional[Dict[str, Any]] = None):
        super().__init__(400, message, "COLLABORATOR_NOT_FOUND", details)
