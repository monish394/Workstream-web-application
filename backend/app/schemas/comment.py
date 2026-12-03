from datetime import datetime
from uuid import UUID
from pydantic import Field
from typing import Optional
from app.schemas.base import BaseRequestSchema, BaseResponseSchema

class TaskCommentCreateRequest(BaseRequestSchema):
    """Used for: POST /tasks/{task_id}/comments"""
    content: Optional[str] = Field(default="", max_length=5000)

class TaskCommentResponse(BaseResponseSchema):
    id: UUID
    task_id: UUID
    user_id: UUID
    author_name: str
    author_role: str
    content: str
    created_at: datetime
