import logging
from typing import Optional, List, Union
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.redis import redis_client
from app.dao.project_dao import project_dao
from app.exceptions.base import AppException
from app.exceptions.project_exceptions import (
    ProjectNotFoundException,
    ProjectNameAlreadyExistsException,
    CollaboratorHasActiveTasksException,
    CollaboratorNotFoundException,
)
from app.models.project import Project
from app.models.user import User
from app.schemas.auth import MessageResponse
from app.schemas.project import (
    ProjectCreateRequest,
    ProjectUpdateRequest,
    ProjectResponse,
    ProjectMemberSummary,
)
from app.services.status_service import ensure_project_statuses

logger = logging.getLogger("workstream.projects")


def _to_project_response(project: Project) -> ProjectResponse:
    member_ids: List[UUID] = []
    members_summary: List[ProjectMemberSummary] = []

    for m in project.members:
        # Archived projects cascade-soft-delete their member links. Keep those
        # memberships in API responses so archive/member views can display them,
        # while always excluding soft-deleted users from active member lists.
        if project.is_deleted or not m.is_deleted:
            if m.user and not m.user.is_deleted:
                member_ids.append(m.user_id)
                members_summary.append(
                    ProjectMemberSummary(
                        id=m.user.id,
                        name=m.user.name,
                        avatar=m.user.avatar,
                    )
                )

    return ProjectResponse(
        id=project.id,
        name=project.name,
        description=project.description or "",
        status=project.status,
        created_by=project.created_by,
        member_ids=member_ids,
        members=members_summary,
        start_date=project.start_date,
        due_date=project.due_date,
        created_at=project.created_at,
        updated_at=project.updated_at,
        is_deleted=project.is_deleted,
    )


class ProjectService:
    async def get_all_projects(
        self,
        db: AsyncSession,
        status_filter: Optional[str] = None,
        include_deleted: bool = False,
    ) -> List[ProjectResponse]:
        projects = await project_dao.get_all(db, status_filter=status_filter, include_deleted=include_deleted)
        return [_to_project_response(p) for p in projects]

    async def get_project_by_id(
        self,
        db: AsyncSession,
        project_id: Union[UUID, str],
    ) -> ProjectResponse:
        try:
            pid = UUID(str(project_id))
        except (ValueError, TypeError):
            raise ProjectNotFoundException("Project not found.", details={"project_id": str(project_id)})

        project = await project_dao.get_by_id(db, pid)
        if not project:
            raise ProjectNotFoundException("Project not found.", details={"project_id": str(project_id)})

        return _to_project_response(project)

    async def create_project(
        self,
        db: AsyncSession,
        payload: ProjectCreateRequest,
        current_admin: User,
    ) -> ProjectResponse:
        clean_name = payload.name.strip()
        if len(clean_name) < 3:
            raise AppException(
                status_code=422,
                message="Project name must be at least 3 characters.",
                error_code="INVALID_PROJECT_NAME",
                details={"min_length": 3},
            )

        if not payload.member_ids:
            raise AppException(
                status_code=400,
                message="A project must have at least 1 assigned team collaborator.",
                error_code="VALIDATION_ERROR",
            )

        # Validate unique project name (case-insensitive)
        existing_proj = await project_dao.get_by_name(db, clean_name)
        if existing_proj:
            raise ProjectNameAlreadyExistsException(
                f"A project with the name '{clean_name}' already exists.",
                details={"name": clean_name},
            )

        # Validate that all assigned collaborators exist in the database
        valid = await project_dao.validate_users_exist(db, payload.member_ids)
        if not valid:
            raise CollaboratorNotFoundException("One or more assigned collaborators not found.")

        project_data = {
            "name": clean_name,
            "description": (payload.description or "").strip(),
            "status": payload.status or "active",
            "created_by": current_admin.id,
            "start_date": payload.start_date,
            "due_date": payload.due_date,
        }

        created = await project_dao.create(db, project_data, payload.member_ids)
        await ensure_project_statuses(db, created.id)
        logger.info("Project created: id=%s name='%s' by admin=%s", created.id, created.name, current_admin.id)

        # Invalidate analytics caches
        try:
            keys = await redis_client.keys("cache:analytics:*")
            if keys:
                await redis_client.delete(*keys)
        except Exception as e:
            logger.warning("Redis error invalidating analytics cache on project create: %s", str(e))

        return _to_project_response(created)

    async def update_project(
        self,
        db: AsyncSession,
        project_id: Union[UUID, str],
        payload: ProjectUpdateRequest,
        current_admin: User,
    ) -> ProjectResponse:
        try:
            pid = UUID(str(project_id))
        except (ValueError, TypeError):
            raise ProjectNotFoundException("Project not found.", details={"project_id": str(project_id)})

        project = await project_dao.get_by_id(db, pid, include_deleted=True)
        if not project:
            raise ProjectNotFoundException("Project not found.", details={"project_id": str(project_id)})

        # If project is currently soft-deleted, only allow updating if admin is restoring it (is_deleted: false)
        if project.is_deleted:
            if payload.is_deleted is not False:
                raise ProjectNotFoundException("Project not found.", details={"project_id": str(project_id)})

        update_data = {}
        if payload.is_deleted is not None:
            update_data["is_deleted"] = payload.is_deleted

        if payload.name is not None:
            clean_name = payload.name.strip()
            if len(clean_name) < 3:
                raise AppException(
                    status_code=422,
                    message="Project name must be at least 3 characters.",
                    error_code="INVALID_PROJECT_NAME",
                    details={"min_length": 3},
                )
            # If changing the name, check for duplicate project name
            if clean_name.lower() != project.name.lower():
                duplicate = await project_dao.get_by_name(db, clean_name, exclude_id=project.id)
                if duplicate:
                    raise ProjectNameAlreadyExistsException(
                        f"A project with the name '{clean_name}' already exists.",
                        details={"name": clean_name},
                    )
            update_data["name"] = clean_name

        if payload.description is not None:
            update_data["description"] = payload.description.strip()

        if payload.status is not None:
            update_data["status"] = payload.status

        if payload.start_date is not None:
            update_data["start_date"] = payload.start_date

        if payload.due_date is not None:
            update_data["due_date"] = payload.due_date

        # If updating collaborators
        if payload.member_ids is not None:
            if len(payload.member_ids) == 0:
                raise AppException(
                    status_code=400,
                    message="A project must have at least 1 assigned team collaborator.",
                    error_code="VALIDATION_ERROR",
                )

            valid = await project_dao.validate_users_exist(db, payload.member_ids)
            if not valid:
                raise CollaboratorNotFoundException("One or more assigned collaborators not found.")

            # Identify members being removed
            current_member_ids = [m.user_id for m in project.members if not m.is_deleted]
            new_member_set = set(payload.member_ids)
            removed_user_ids = [uid for uid in current_member_ids if uid not in new_member_set]

            # Check if any removed member has active tasks assigned in this project
            if removed_user_ids:
                blocked_assignees = await project_dao.get_active_task_assignees(
                    db, project.id, removed_user_ids
                )
                if blocked_assignees:
                    raise CollaboratorHasActiveTasksException(
                        "Cannot remove member because they have active assigned tasks in this project. Please reassign or delete their tasks first.",
                        details={"blocked_user_ids": [str(uid) for uid in blocked_assignees]},
                    )

        updated = await project_dao.update(
            db, project, update_data, new_member_ids=payload.member_ids
        )
        logger.info("Project updated: id=%s by admin=%s", updated.id, current_admin.id)

        # Invalidate analytics caches
        try:
            keys = await redis_client.keys("cache:analytics:*")
            if keys:
                await redis_client.delete(*keys)
        except Exception as e:
            logger.warning("Redis error invalidating analytics cache on project update: %s", str(e))

        return _to_project_response(updated)

    async def delete_project(
        self,
        db: AsyncSession,
        project_id: Union[UUID, str],
        current_admin: User,
        permanent: bool = False,
    ) -> MessageResponse:
        try:
            pid = UUID(str(project_id))
        except (ValueError, TypeError):
            raise ProjectNotFoundException("Project not found.", details={"project_id": str(project_id)})

        project = await project_dao.get_by_id(
            db, pid, include_deleted=permanent
        )
        if not project:
            raise ProjectNotFoundException("Project not found.", details={"project_id": str(project_id)})

        if permanent:
            if not project.is_deleted:
                raise AppException(
                    409,
                    "Only soft-deleted projects can be permanently deleted.",
                    "PROJECT_NOT_SOFT_DELETED",
                    details={"project_id": str(pid)},
                )
            await project_dao.permanently_delete(db, project)
            logger.info(
                "Project permanently deleted: id=%s by admin=%s (including child tasks)",
                pid,
                current_admin.id,
            )
            message = "Project permanently deleted."
        else:
            await project_dao.soft_delete(db, project)
            logger.info("Project soft-deleted: id=%s by admin=%s (cascaded to child tasks)", pid, current_admin.id)
            message = "Project deleted successfully."

        # Invalidate analytics caches
        try:
            keys = await redis_client.keys("cache:analytics:*")
            if keys:
                await redis_client.delete(*keys)
        except Exception as e:
            logger.warning("Redis error invalidating analytics cache on project delete: %s", str(e))

        return MessageResponse(
            success=True,
            message=message,
        )


project_service = ProjectService()
