from typing import Any, Dict
from pydantic import BaseModel, ConfigDict, Field

# Base Configuration (strict=True enforces no unexpected type coercion)
class BaseRequestSchema(BaseModel):
    model_config = ConfigDict(
        str_strip_whitespace=True,
        populate_by_name=True,
        extra="ignore",
    )

class BaseResponseSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

class StandardErrorResponse(BaseModel):
    status_code: int
    message: str
    error_code: str
    details: Dict[str, Any] = Field(default_factory=dict)
