from datetime import datetime
from typing import Optional, List
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field
from app.schemas.base import BaseRequestSchema, BaseResponseSchema


class ProjectMemberSummary(BaseModel):
    """Minimal member details for project headers and badges (id, name, avatar)"""
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    avatar: Optional[str] = None


class ProjectCreateRequest(BaseRequestSchema):
    """Used for: POST /projects"""

    name: str = Field(..., min_length=3, max_length=200, description="Project name")
    description: Optional[str] = Field("", description="Detailed scope and notes")
    member_ids: List[UUID] = Field(
        ...,
        min_length=1,
        alias="memberIds",
        description="Assigned collaborator UUIDs (minimum 1)",
    )
    status: Optional[str] = Field("active", pattern="^(active|completed|archived)$")
    start_date: Optional[datetime] = Field(None, alias="startDate", description="Project start date")
    due_date: Optional[datetime] = Field(None, alias="dueDate", description="Target project due date")


class ProjectUpdateRequest(BaseRequestSchema):
    """Used for: PATCH /projects/{project_id}"""

    name: Optional[str] = Field(None, min_length=3, max_length=200)
    description: Optional[str] = None
    member_ids: Optional[List[UUID]] = Field(None, alias="memberIds")
    status: Optional[str] = Field(None, pattern="^(active|completed|archived)$")
    start_date: Optional[datetime] = Field(None, alias="startDate")
    due_date: Optional[datetime] = Field(None, alias="dueDate")
    is_deleted: Optional[bool] = Field(None, alias="isDeleted", description="Set to false to restore a soft-deleted project")


class ProjectResponse(BaseResponseSchema):
    """Used for project responses across all project endpoints"""
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: UUID
    name: str
    description: Optional[str] = ""
    status: str
    created_by: UUID
    member_ids: List[UUID] = Field(default_factory=list)
    members: List[ProjectMemberSummary] = Field(default_factory=list)
    start_date: Optional[datetime] = Field(None, alias="startDate")
    due_date: Optional[datetime] = Field(None, alias="dueDate")
    created_at: datetime
    updated_at: Optional[datetime] = None
    is_deleted: bool = False
