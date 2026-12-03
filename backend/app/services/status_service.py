import logging
from typing import List, Union
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.redis import redis_client
from app.dao.status_dao import status_dao, get_public_status_slug
from app.dao.project_dao import project_dao
from app.exceptions.auth_exceptions import AdminPrivilegesRequiredException
from app.exceptions.project_exceptions import ProjectNotFoundException
from app.exceptions.status_exceptions import (
    StatusNotFoundException,
    MaxStatusLimitReachedException,
    StatusSlugExistsException,
    DefaultStatusCannotBeDeletedException,
    ProjectIdRequiredException,
    ReservedStatusException,
)
from app.models.status import TaskStatus
from app.models.user import User
from app.schemas.auth import MessageResponse
from app.schemas.status import StatusCreateRequest, StatusReorderRequest, StatusResponse

logger = logging.getLogger("workstream.statuses")


async def ensure_project_statuses(db: AsyncSession, project_id: UUID) -> None:
    await status_dao.ensure_project_statuses(db, project_id)


def _to_status_response(status: TaskStatus) -> StatusResponse:
    return StatusResponse(
        id=status.id,
        slug=get_public_status_slug(status),
        label=status.label,
        color=status.color,
        order_num=status.order_num,
        is_default=status.is_default,
        project_id=status.project_id,
    )


class StatusService:
    async def get_all_statuses(
        self,
        db: AsyncSession,
        project_id: str | None = None,
        include_all: bool = False,
    ) -> List[StatusResponse]:
        parsed_project_id = UUID(project_id) if project_id else None
        statuses = await status_dao.get_all_active(
            db,
            project_id=parsed_project_id,
            include_all=include_all,
        )
        filtered = [
            _to_status_response(status)
            for status in statuses
            if get_public_status_slug(status).strip().lower() != "in-review"
            and status.label.strip().lower() != "in review"
        ]
        if parsed_project_id is None and include_all:
            deduped: dict[str, StatusResponse] = {}
            for item in filtered:
                key = item.slug.strip().lower()
                if key not in deduped:
                    deduped[key] = item
            return list(deduped.values())
        return filtered

    async def reorder_statuses(
        self,
        db: AsyncSession,
        payload: StatusReorderRequest,
        current_admin: User,
    ) -> List[StatusResponse]:
        if current_admin.role != "admin":
            raise AdminPrivilegesRequiredException("Admin privileges required to reorder statuses.")

        project = await project_dao.get_by_id(db, payload.project_id)
        if project is None:
            raise ProjectNotFoundException("Project not found.")

        await status_dao.ensure_project_statuses(db, payload.project_id)
        slug_orders = [
            (slug.strip().lower(), index)
            for index, slug in enumerate(payload.status_slugs, start=1)
        ]
        try:
            await status_dao.set_orders(db, payload.project_id, slug_orders)
        except ValueError as exc:
            raise StatusNotFoundException(
                "The requested status order does not match this project's active statuses.",
                details={"project_id": str(payload.project_id)},
            ) from exc
        return await self.get_all_statuses(db, project_id=str(payload.project_id))

    async def create_status(
        self,
        db: AsyncSession,
        payload: StatusCreateRequest,
        current_admin: User,
    ) -> StatusResponse:
        if current_admin.role != "admin":
            raise AdminPrivilegesRequiredException("Admin privileges required to create statuses.")

        project_id = payload.project_id
        if project_id is None:
            raise ProjectIdRequiredException(
                details={"project_id": None},
            )

        project = await project_dao.get_by_id(db, project_id)
        if project is None:
            raise ProjectNotFoundException("Project not found.")

        await status_dao.ensure_project_statuses(db, project_id)

        # Enforce a hard cap of 5 statuses per project (3 defaults + 2 custom).
        active_count = await status_dao.count_active(db, project_id=project_id)
        if active_count >= 5:
            raise MaxStatusLimitReachedException(
                "Maximum limit of 5 task statuses reached. Delete an existing status to add a new one.",
                details={"active_count": active_count, "max_limit": 5},
            )

        import re
        if payload.slug and payload.slug.strip():
            clean_slug = payload.slug.strip().lower()
        else:
            clean_slug = re.sub(r"[^a-z0-9]+", "-", payload.label.lower()).strip("-")
            if not clean_slug:
                clean_slug = "custom-status"

        if clean_slug == "in-review" or payload.label.strip().lower() == "in review":
            raise ReservedStatusException()

        project_suffix = project_id.hex[:8]
        base_length = 50 - len(project_suffix) - 1
        project_scoped_slug = f"{clean_slug[:base_length].rstrip('-')}-{project_suffix}"

        existing_project_status = await status_dao.get_by_slug(db, project_scoped_slug, project_id, include_deleted=True)
        existing_legacy_status = await status_dao.get_by_slug(db, clean_slug, project_id, include_deleted=True)
        existing_default_status = await status_dao.get_by_slug(db, clean_slug, None)
        existing_deleted_status = existing_project_status or existing_legacy_status
        if existing_deleted_status and existing_deleted_status.is_deleted:
            existing_deleted_status.is_deleted = False
            existing_deleted_status.label = payload.label.strip()
            existing_deleted_status.color = payload.color.strip()
            existing_deleted_status.project_id = project_id
            await db.commit()
            await db.refresh(existing_deleted_status)
            created = existing_deleted_status
        elif existing_project_status or existing_legacy_status or existing_default_status:
            raise StatusSlugExistsException(
                f"A status with slug '{clean_slug}' already exists in this project.",
                details={"slug": clean_slug, "project_id": str(project_id)},
            )
        else:
            created = None

        order_num = payload.order_num if payload.order_num is not None else (active_count + 1)

        status_data = {
            "slug": project_scoped_slug,
            "label": payload.label.strip(),
            "color": payload.color.strip(),
            "order_num": order_num,
            "is_default": False,
            "project_id": project_id,
        }
        if created is None:
            created = await status_dao.create(db, status_data)

        if payload.order_num is None:
            active_statuses = await status_dao.get_all_active(db, project_id=project_id)
            created_public_slug = get_public_status_slug(created).lower()
            non_completed_slugs: list[str] = []
            completed_slugs: list[str] = []
            for st in active_statuses:
                pub = get_public_status_slug(st).lower()
                if pub == "completed":
                    completed_slugs.append(pub)
                elif pub != created_public_slug:
                    non_completed_slugs.append(pub)
            if created_public_slug == "completed":
                completed_slugs.append(created_public_slug)
            else:
                non_completed_slugs.append(created_public_slug)
            ordered_slugs = non_completed_slugs + completed_slugs
            slug_orders = [(slug, idx) for idx, slug in enumerate(ordered_slugs, start=1)]
            await status_dao.set_orders(db, project_id, slug_orders)
            created.order_num = dict(slug_orders).get(created_public_slug, created.order_num)

        logger.info("Custom task status created/restored: id=%s slug='%s' order=%d by admin=%s", created.id, created.slug, created.order_num, current_admin.id)

        try:
            keys = await redis_client.keys("cache:analytics:*")
            if keys:
                await redis_client.delete(*keys)
        except Exception as e:
            logger.warning("Redis error invalidating analytics cache on status create: %s", str(e))

        return _to_status_response(created)

    async def delete_status(
        self,
        db: AsyncSession,
        status_id: Union[UUID, str],
        current_admin: User,
        project_id: str | None = None,
    ) -> MessageResponse:
        if current_admin.role != "admin":
            raise AdminPrivilegesRequiredException("Admin privileges required to delete statuses.")

        try:
            parsed_status_id = UUID(str(status_id))
            status = await status_dao.get_by_id(db, parsed_status_id)
        except (ValueError, TypeError):
            if not project_id:
                status = None
            else:
                status = await status_dao.get_by_public_slug(db, str(status_id), UUID(project_id))
        if not status or status.is_deleted:
            raise StatusNotFoundException(
                "Task status not found.",
                details={"status_id": str(status_id)},
            )

        if status.is_default:
            raise DefaultStatusCannotBeDeletedException(
                "Default workflow statuses cannot be deleted.",
                details={"slug": status.slug, "order_num": status.order_num},
            )

        await status_dao.soft_delete(db, status)
        logger.info("Task status soft-deleted: id=%s slug='%s' by admin=%s", status.id, status.slug, current_admin.id)

        try:
            keys = await redis_client.keys("cache:analytics:*")
            if keys:
                await redis_client.delete(*keys)
        except Exception as e:
            logger.warning("Redis error invalidating analytics cache on status delete: %s", str(e))

        return MessageResponse(
            success=True,
            message="Task status deleted successfully.",
        )

status_service = StatusService()
