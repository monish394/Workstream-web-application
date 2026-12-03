from typing import Any, Dict, Optional
from fastapi import Request
from fastapi.responses import JSONResponse

class AppException(Exception):
    """
    Base exception for all application errors.
    Matches QA_TEST_DOCUMENTATION.md Section 5 format:
    {
      "status_code": 404,
      "message": "Project not found.",
      "error_code": "PROJECT_NOT_FOUND",
      "details": { ... }
    }
    """
    def __init__(
        self,
        status_code: int,
        message: str,
        error_code: str,
        details: Optional[Dict[str, Any]] = None,
    ):
        self.status_code = status_code
        self.message = message
        self.error_code = error_code
        self.details = details or {}
        super().__init__(self.message)

async def app_exception_handler(request: Request, exc: AppException) -> JSONResponse:
    """
    Centralized exception handler that intercepts AppException
    and renders standard JSON response to the client.
    """
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "status_code": exc.status_code,
            "message": exc.message,
            "error_code": exc.error_code,
            "details": exc.details,
        },
    )


class ServiceUnavailableException(AppException):
    def __init__(self, message: str = "Database connection failed.", details: Optional[Dict[str, Any]] = None):
        super().__init__(503, message, "SERVICE_UNAVAILABLE", details)
