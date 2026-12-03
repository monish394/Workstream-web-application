from datetime import datetime
from typing import Optional, List
from uuid import UUID
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from app.schemas.base import BaseRequestSchema, BaseResponseSchema

class UserInviteRequest(BaseRequestSchema):
    """Used for: POST /users/invite"""
    name: str = Field(..., min_length=2, max_length=150, description="Invited user name", examples=["Sarah Connor"])
    email: EmailStr = Field(..., description="Invited user email", examples=["sarah@workstream.io"])

class UserResendInviteRequest(BaseRequestSchema):
    """Used for: POST /users/resend-invite"""
    email: Optional[EmailStr] = None
    id: Optional[str] = None


class UserUpdateRequest(BaseRequestSchema):
    """Used for: PATCH /users/{user_id}"""
    name: Optional[str] = Field(None, min_length=2, max_length=150)
    current_password: Optional[str] = Field(None, min_length=6, alias="currentPassword")
    new_password: Optional[str] = Field(None, min_length=6, alias="newPassword")
    avatar: Optional[str] = None
    role: Optional[str] = None
    status: Optional[str] = None
    is_deleted: Optional[bool] = Field(
        None,
        alias="isDeleted",
        description="Set to false to restore a soft-deleted user",
    )

class UserResponse(BaseResponseSchema):
    id: UUID
    email: EmailStr
    name: str
    role: str
    status: str
    avatar: Optional[str] = None
    created_at: datetime
    is_deleted: bool = Field(False, alias="isDeleted")

class PaginationMeta(BaseModel):
    limit: int
    offset: int
    total: int
    has_more: bool

class PaginatedUserResponse(BaseModel):
    items: List[UserResponse]
    pagination: PaginationMeta
