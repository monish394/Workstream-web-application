import logging
from typing import List, Optional, Union
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.dao.activity_dao import activity_dao
from app.exceptions.task_exceptions import ActivityNotFoundException
from app.models.activity import Activity
from app.models.user import User
from app.schemas.activity import ActivityResponse
from app.schemas.auth import MessageResponse

logger = logging.getLogger("workstream.activities")


def _to_activity_response(activity: Activity) -> ActivityResponse:
    return ActivityResponse(
        id=activity.id,
        user_id=activity.user_id,
        type=activity.type,
        message=activity.message,
        is_read=activity.is_read,
        actor_name=activity.actor_name,
        created_at=activity.created_at,
        project_id=activity.project_id,
        task_id=activity.task_id,
    )


class ActivityService:
    async def get_activities(
        self,
        db: AsyncSession,
        current_user: User,
        unread_only: bool = False,
        user_id: Optional[UUID] = None,
        all_workspace: bool = False,
    ) -> List[ActivityResponse]:
        """
        Retrieves notification feed.
        - By default, queries activities where user_id = current_user.id.
        - Admins can pass user_id to inspect a specific member, or all_workspace=True for workspace-wide feed.
        """
        target_user_id = current_user.id
        if current_user.role == "admin":
            if user_id is not None:
                target_user_id = user_id
            elif all_workspace:
                target_user_id = None

        activities = await activity_dao.get_activities(
            db,
            user_id=target_user_id,
            unread_only=unread_only,
        )
        return [_to_activity_response(a) for a in activities]

    async def mark_as_read(
        self,
        db: AsyncSession,
        current_user: User,
        activity_id: Optional[Union[UUID, str]] = None,
        all_read: bool = False,
    ) -> MessageResponse:
        """
        Marks a specific notification or all notifications for current user as read.
        """
        if activity_id is not None:
            activity = await activity_dao.get_by_id(db, activity_id)
            if not activity or activity.is_deleted:
                raise ActivityNotFoundException(
                    "Activity not found.",
                    details={"activity_id": str(activity_id)},
                )

            # Security: A member can mark their own notifications or activities on their assigned tasks
            if current_user.role != "admin" and activity.user_id != current_user.id:
                allowed = False
                if activity.task_id is not None:
                    from app.dao.task_dao import task_dao
                    task = await task_dao.get_by_id(db, activity.task_id)
                    if task and not task.is_deleted and task.assignee_id == current_user.id:
                        allowed = True
                if not allowed:
                    raise ActivityNotFoundException(
                        "Activity not found.",
                        details={"activity_id": str(activity_id)},
                    )

            await activity_dao.mark_single_read(db, activity)
        else:
            # Mark all as read for current user (or whole workspace if admin)
            target_id = None if current_user.role == "admin" else current_user.id
            await activity_dao.mark_all_read(db, target_id)

        return MessageResponse(
            success=True,
            message="Activities marked as read.",
        )


activity_service = ActivityService()
