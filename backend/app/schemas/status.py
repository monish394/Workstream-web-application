from typing import Optional, Union
from uuid import UUID
from pydantic import Field
from app.schemas.base import BaseRequestSchema, BaseResponseSchema

class StatusCreateRequest(BaseRequestSchema):
    """Used for: POST /statuses"""
    slug: Optional[str] = Field(None, min_length=2, max_length=50, pattern="^[a-z0-9-]+$")
    label: str = Field(..., min_length=2, max_length=80)
    color: str = Field("#6366f1", pattern="^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$")
    order_num: Optional[int] = Field(None, ge=1, le=5)
    project_id: Optional[UUID] = None

class StatusReorderRequest(BaseRequestSchema):
    project_id: UUID
    status_slugs: list[str] = Field(..., min_length=1, max_length=5)


class StatusResponse(BaseResponseSchema):
    id: Union[UUID, str]
    slug: str
    label: str
    color: str
    order_num: int
    is_default: bool = False
    project_id: Optional[UUID] = None

