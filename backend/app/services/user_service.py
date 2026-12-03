import json
import logging
from typing import List, Optional, Union
from uuid import UUID
from datetime import datetime, timezone
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.dao.user_dao import user_dao
from app.models.task import Task
from app.models.user import User
from app.schemas.user import (
    PaginatedUserResponse,
    PaginationMeta,
    UserResponse,
    UserUpdateRequest,
    UserInviteRequest,
    UserResendInviteRequest,
)
from app.schemas.auth import MessageResponse
from app.core.security import hash_password, verify_password
from app.core.redis import redis_client
from app.exceptions import (
    AppException,
    UserNotFoundException,
    PermissionDeniedException,
    AdminPrivilegesRequiredException,
    IncorrectPasswordException,
)
from app.services.auth_service import auth_service

logger = logging.getLogger("workstream.users")

# Standardized Redis cache keys and TTL
USERS_CACHE_KEY = "cache:users:list"
USERS_CACHE_TTL = 600  # 10 minutes


async def _invalidate_users_cache() -> None:
    """Helper to invalidate user, project, and analytics caches in Redis."""
    try:
        await redis_client.delete(USERS_CACHE_KEY)
        project_keys = await redis_client.keys("cache:projects:*")
        if project_keys:
            await redis_client.delete(*project_keys)
        analytics_keys = await redis_client.keys("cache:analytics:*")
        if analytics_keys:
            await redis_client.delete(*analytics_keys)
        logger.debug("Redis caches invalidated for user/project/analytics")
    except Exception as e:
        logger.warning("Redis error invalidating %s: %s", USERS_CACHE_KEY, str(e))


class UserService:
    async def _get_user_or_404(
        self,
        db: AsyncSession,
        identifier: Union[str, UUID],
        include_deleted: bool = False,
    ) -> User:
        """
        Retrieves an active user by UUID or email string.
        Raises UserNotFoundException (HTTP 404) if the user does not exist or was deleted.
        """
        user = None
        ident_str = str(identifier).strip()
        try:
            user_uuid = UUID(ident_str)
            user = await user_dao.get_by_id(db, user_uuid, include_deleted=include_deleted)
        except (ValueError, TypeError):
            # Not a valid UUID, attempt lookup by email
            user = await user_dao.get_by_email(db, ident_str.lower(), include_deleted=include_deleted)

        if not user or (user.is_deleted and not include_deleted):
            raise UserNotFoundException(f"User with identifier '{ident_str}' not found.")
        return user

    async def get_all_users(
        self,
        db: AsyncSession,
        is_deleted: bool = False,
        limit: int = 5,
        offset: int = 0,
        role: Optional[str] = None,
        search: Optional[str] = None,
    ) -> PaginatedUserResponse:
        """
        Returns a page of active or deleted workspace users.
        The full active directory is cached in Redis for 10 minutes.
        """
        responses: Optional[List[UserResponse]] = None
        if not is_deleted:
            try:
                cached_raw = await redis_client.get(USERS_CACHE_KEY)
                if cached_raw:
                    items = json.loads(cached_raw)
                    logger.debug("Cache hit for %s (%d items)", USERS_CACHE_KEY, len(items))
                    responses = [UserResponse.model_validate(item) for item in items]
            except Exception as e:
                logger.warning("Redis cache read error for %s: %s", USERS_CACHE_KEY, str(e))

        if responses is None:
            users = (
                await user_dao.get_all_deleted(db)
                if is_deleted
                else await user_dao.get_all_active(db)
            )
            responses = [UserResponse.model_validate(u) for u in users]

            if not is_deleted:
                try:
                    payload = json.dumps([r.model_dump(mode="json", by_alias=True) for r in responses])
                    await redis_client.set(USERS_CACHE_KEY, payload, ex=USERS_CACHE_TTL)
                    logger.debug(
                        "Populated Redis cache %s with %d users (TTL=%ds)",
                        USERS_CACHE_KEY,
                        len(responses),
                        USERS_CACHE_TTL,
                    )
                except Exception as e:
                    logger.warning("Redis cache write error for %s: %s", USERS_CACHE_KEY, str(e))

        if role:
            responses = [user for user in responses if user.role == role]
        if search:
            query = search.strip().lower()
            responses = [
                user
                for user in responses
                if query in user.name.lower() or query in user.email.lower()
            ]

        total = len(responses)
        items = responses[offset : offset + limit]
        return PaginatedUserResponse(
            items=items,
            pagination=PaginationMeta(
                limit=limit,
                offset=offset,
                total=total,
                has_more=offset + len(items) < total,
            ),
        )

    async def get_user_by_id(self, db: AsyncSession, user_id: Union[str, UUID]) -> UserResponse:
        """Fetches a specific user by ID or email."""
        user = await self._get_user_or_404(db, user_id)
        return UserResponse.model_validate(user)

    async def update_user(
        self,
        db: AsyncSession,
        user_id: Union[str, UUID],
        payload: UserUpdateRequest,
        current_user: User,
    ) -> UserResponse:
        """
        Updates user profile attributes, credentials, or administrative roles/status.
        - Regular members can only update their own profile (name, avatar, or own password).
        - Admins can update roles, status, and any user profile.
        Automatically invalidates 'cache:users:list'.
        """
        target_user = await self._get_user_or_404(db, user_id, include_deleted=True)

        if target_user.is_deleted:
            if payload.is_deleted is not False:
                raise UserNotFoundException(f"User with identifier '{user_id}' not found.")
            if not current_user.role == "admin":
                raise AdminPrivilegesRequiredException("Only administrators can restore users.")

        is_admin = current_user.role == "admin"
        is_self = current_user.id == target_user.id

        if not is_admin and not is_self:
            raise PermissionDeniedException("You do not have permission to modify this profile.")

        update_dict = {}

        if target_user.is_deleted:
            update_dict["is_deleted"] = False
            update_dict["status"] = payload.status.strip().lower() if payload.status else "active"
        elif payload.is_deleted is not None and payload.is_deleted is not False:
            raise PermissionDeniedException("Only deleted users can be restored.")

        # 1. Basic profile fields
        if payload.name is not None and payload.name.strip():
            update_dict["name"] = payload.name.strip()
        if payload.avatar is not None:
            update_dict["avatar"] = payload.avatar.strip()

        # 2. Administrative fields (role & status)
        if payload.role is not None:
            if not is_admin:
                raise AdminPrivilegesRequiredException("Only administrators can change user roles.")
            update_dict["role"] = payload.role.strip().lower()

        if payload.status is not None and not target_user.is_deleted:
            if not is_admin:
                raise AdminPrivilegesRequiredException("Only administrators can change account status.")
            update_dict["status"] = payload.status.strip().lower()

        # 3. Password change
        new_pwd = payload.new_password
        if new_pwd:
            current_pwd = payload.current_password
            requires_old_password = (
                not is_admin
                or target_user.id == current_user.id
                or current_pwd is not None
            )
            if requires_old_password and target_user.hashed_password:
                if not current_pwd:
                    raise IncorrectPasswordException("Current password is required to set a new password.")
                if not verify_password(current_pwd, target_user.hashed_password):
                    raise IncorrectPasswordException("Current password does not match.")

            update_dict["hashed_password"] = hash_password(new_pwd)

        if update_dict:
            target_user = await user_dao.update(db, target_user, update_dict)
            if target_user.status != "active":
                # Deactivated / suspended user session keys evicted immediately
                try:
                    await redis_client.delete(
                        f"userid:{target_user.id}",
                        f"refresh_token:{target_user.id}",
                        f"session:user:{target_user.id}",
                        f"user:session:{target_user.id}",
                        f"refresh_token:user:{target_user.id}",
                        f"refresh:{target_user.id}",
                    )
                except Exception as e:
                    logger.warning("Redis error revoking session on user deactivation: %s", str(e))
            await _invalidate_users_cache()

        return UserResponse.model_validate(target_user)

    async def delete_user(
        self,
        db: AsyncSession,
        user_id: Union[str, UUID],
        current_admin: User,
        permanent: bool = False,
    ) -> MessageResponse:
        """
        Soft-deletes a user and revokes their active Redis session and refresh token.
        Admin privileges required.
        Automatically invalidates 'cache:users:list'.
        """
        if current_admin.role != "admin":
            raise AdminPrivilegesRequiredException("Admin privileges required.")

        target_user = await self._get_user_or_404(
            db, user_id, include_deleted=permanent
        )

        # Prevent admin from deleting their own active session
        if target_user.id == current_admin.id:
            raise PermissionDeniedException("You cannot delete your own active administrator account.")

        target_user_id = target_user.id
        target_user_email = target_user.email
        if permanent:
            if not target_user.is_deleted:
                raise AppException(
                    409,
                    "Only soft-deleted members can be permanently deleted.",
                    "USER_NOT_SOFT_DELETED",
                    details={"user_id": str(target_user.id)},
                )

            project_count, task_count = await user_dao.get_created_content_counts(
                db, target_user.id
            )
            if project_count or task_count:
                raise AppException(
                    409,
                    "This member created projects or tasks. Permanently delete those records first.",
                    "USER_HAS_CREATED_CONTENT",
                    details={
                        "project_count": project_count,
                        "task_count": task_count,
                    },
                )

            try:
                await user_dao.permanently_delete(db, target_user)
            except IntegrityError as exc:
                await db.rollback()
                logger.warning(
                    "Permanent user deletion blocked by related records: user_id=%s",
                    target_user_id,
                )
                raise AppException(
                    409,
                    "This member still has related records and cannot be permanently deleted.",
                    "USER_HAS_RELATED_RECORDS",
                    details={"user_id": str(target_user_id)},
                ) from exc

            logger.info(
                "User permanently deleted: id=%s by admin=%s",
                target_user_id,
                current_admin.id,
            )
            message = f"User '{target_user_email}' has been permanently deleted."
        else:
            # Block soft-deleting a member who still has active assigned tasks
            active_task_res = await db.execute(
                select(func.count(Task.id)).where(
                    Task.assignee_id == target_user_id,
                    Task.is_deleted.is_(False),
                )
            )
            active_task_count = active_task_res.scalar_one()
            if active_task_count > 0:
                raise AppException(
                    409,
                    f"Cannot delete member '{target_user.name}' because they have {active_task_count} active assigned task(s). Reassign or remove their tasks first.",
                    "USER_HAS_ACTIVE_TASKS",
                    details={"active_task_count": active_task_count},
                )

            # Soft delete & deactivate
            await user_dao.update(
                db,
                target_user,
                {
                    "is_deleted": True,
                    "status": "suspended",
                    "deleted_at": datetime.now(timezone.utc),
                },
            )
            message = f"User '{target_user_email}' has been successfully deleted."

        # Evict all active session keys from Redis for deleted user
        session_keys = [
            f"userid:{target_user_id}",
            f"refresh_token:{target_user_id}",
            f"session:user:{target_user_id}",
            f"user:session:{target_user_id}",
            f"refresh_token:user:{target_user_id}",
            f"refresh:{target_user_id}",
        ]
        try:
            await redis_client.delete(*session_keys)
            logger.info("Revoked active session keys from Redis for deleted user: %s", session_keys)
        except Exception as e:
            logger.warning("Redis error revoking session keys for %s: %s", target_user_id, str(e))

        await _invalidate_users_cache()

        return MessageResponse(
            success=True,
            message=message,
        )

    async def invite_user(
        self,
        db: AsyncSession,
        payload: UserInviteRequest,
        current_admin: User,
    ) -> UserResponse:
        """Delegates invite dispatching to auth_service and ensures cache is invalidated."""
        res = await auth_service.invite_user(db, payload, current_admin)
        await _invalidate_users_cache()
        return res

    async def resend_invite(
        self,
        db: AsyncSession,
        payload: UserResendInviteRequest,
        current_admin: User,
    ) -> MessageResponse:
        """Delegates invite resending to auth_service and ensures cache is invalidated."""
        res = await auth_service.resend_invite(db, payload, current_admin)
        await _invalidate_users_cache()
        return res


user_service = UserService()
