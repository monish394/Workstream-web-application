from datetime import datetime
from typing import Optional, Union
from uuid import UUID
from app.schemas.base import BaseResponseSchema

class ActivityResponse(BaseResponseSchema):
    id: Union[UUID, str]
    user_id: UUID
    type: str
    message: str
    is_read: bool
    actor_name: Optional[str] = None
    created_at: datetime
    project_id: Optional[UUID] = None
    task_id: Optional[UUID] = None
