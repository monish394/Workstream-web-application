from typing import List, Optional, Union
from uuid import UUID
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User
from app.schemas.activity import ActivityResponse
from app.schemas.auth import MessageResponse
from app.services.activity_service import activity_service


class ActivityHandler:
    async def get_activities(
        self,
        db: AsyncSession,
        current_user: User,
        unread_only: bool = False,
        user_id: Optional[UUID] = None,
        all_workspace: bool = False,
    ) -> List[ActivityResponse]:
        return await activity_service.get_activities(
            db=db,
            current_user=current_user,
            unread_only=unread_only,
            user_id=user_id,
            all_workspace=all_workspace,
        )

    async def mark_as_read(
        self,
        db: AsyncSession,
        current_user: User,
        activity_id: Optional[Union[UUID, str]] = None,
        all_read: bool = False,
    ) -> MessageResponse:
        return await activity_service.mark_as_read(
            db=db,
            current_user=current_user,
            activity_id=activity_id,
            all_read=all_read,
        )


activity_handler = ActivityHandler()
