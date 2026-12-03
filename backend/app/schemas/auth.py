from typing import Optional, Dict, Any, Union
from uuid import UUID
from pydantic import BaseModel, EmailStr, Field
from app.schemas.base import BaseRequestSchema

class UserLoginRequest(BaseRequestSchema):
    """Used for: POST /auth/login"""
    email: EmailStr = Field(
        ...,
        description="Login email",
        examples=["user@example.com"],
    )
    password: str = Field(
        ...,
        min_length=6,
        description="Login password",
        examples=["StrongPass123"],
    )

class RefreshTokenRequest(BaseRequestSchema):
    """Used for: POST /auth/refresh"""
    refresh_token: str = Field(..., min_length=20)

class UserLogoutRequest(BaseRequestSchema):
    """Used for: POST /auth/logout (Access Token Only)"""
    access_token: str = Field(..., min_length=20, description="Access token to identify user session")

class UserRegisterRequest(BaseRequestSchema):
    """Used for: POST /auth/register"""
    name: str = Field(..., min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(..., min_length=8)

class InviteAcceptRequest(BaseRequestSchema):
    """Used for: POST /auth/invites/accept"""
    token: Optional[str] = None
    email: Optional[EmailStr] = None
    password: str = Field(..., min_length=6)

# Response Schemas
class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    access_token_expires_in: int = 3600
    refresh_token_expires_in: int = 604800

class MessageResponse(BaseModel):
    success: bool = True
    message: str

class UserRegisterResponse(BaseModel):
    """Returned by: POST /auth/register (user_id excluded per spec)"""
    success: bool = True
    message: str
    email: EmailStr
    name: str
    role: str

class InviteValidateResponse(BaseModel):
    valid: bool = True
    user: Optional[Dict[str, Any]] = None
    error: Optional[str] = None

class InviteAcceptResponse(BaseModel):
    success: bool = True
    message: str = "Account activated successfully!"
    user: Optional[Dict[str, Any]] = None
