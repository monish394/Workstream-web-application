from datetime import datetime
from typing import Optional, List
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field
from app.schemas.base import BaseRequestSchema, BaseResponseSchema
from app.schemas.comment import TaskCommentResponse


class TaskCreateRequest(BaseRequestSchema):
    """Used for: POST /tasks"""

    project_id: UUID = Field(..., alias="projectId", description="Parent project UUID")
    title: str = Field(..., min_length=3, max_length=255, description="Task title")
    description: Optional[str] = Field("", description="Requirements and notes")
    status_slug: Optional[str] = Field("todo", alias="status", max_length=50, description="Kanban status slug")
    priority: str = Field("medium", pattern="^(low|medium|high)$", description="Priority level")
    assignee_id: Optional[UUID] = Field(None, alias="assigneeId", description="Assigned member UUID")
    start_date: Optional[datetime] = Field(None, alias="startDate", description="Target start timestamp")
    due_date: Optional[datetime] = Field(None, alias="dueDate", description="Target completion timestamp")
    tags: List[str] = Field(default_factory=list, description="Categorization tags")


class TaskUpdateRequest(BaseRequestSchema):
    """Used for: PATCH /tasks/{task_id}"""


    title: Optional[str] = Field(None, min_length=3, max_length=255)
    description: Optional[str] = None
    status_slug: Optional[str] = Field(None, alias="status", max_length=50)
    priority: Optional[str] = Field(None, pattern="^(low|medium|high)$")
    assignee_id: Optional[UUID] = Field(None, alias="assigneeId")
    start_date: Optional[datetime] = Field(None, alias="startDate")
    due_date: Optional[datetime] = Field(None, alias="dueDate")
    tags: Optional[List[str]] = None
    is_deleted: Optional[bool] = Field(None, alias="isDeleted", description="Set to false to restore a soft-deleted task")


class TaskResponse(BaseResponseSchema):
    """Used for task responses matching QA_TEST_DOCUMENTATION.md Section 6"""
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: UUID
    project_id: UUID
    title: str
    description: Optional[str] = ""
    status_slug: str
    status: Optional[str] = None
    priority: str
    assignee_id: Optional[UUID] = None
    assignee_name: Optional[str] = None
    start_date: Optional[datetime] = None
    due_date: Optional[datetime] = None
    tags: List[str] = Field(default_factory=list)
    created_by: Optional[UUID] = None
    created_at: datetime
    updated_at: Optional[datetime] = None
    is_deleted: bool = False
    comments: List[TaskCommentResponse] = Field(default_factory=list)
