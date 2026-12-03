from typing import List, Optional, Union
from uuid import UUID
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User
from app.schemas.auth import MessageResponse
from app.schemas.project import (
    ProjectCreateRequest,
    ProjectUpdateRequest,
    ProjectResponse,
)
from app.services.project_service import project_service


class ProjectHandler:
    async def get_all_projects(
        self,
        db: AsyncSession,
        status_filter: Optional[str] = None,
        include_deleted: bool = False,
    ) -> List[ProjectResponse]:
        return await project_service.get_all_projects(db, status_filter=status_filter, include_deleted=include_deleted)

    async def get_project_by_id(
        self,
        db: AsyncSession,
        project_id: Union[UUID, str],
    ) -> ProjectResponse:
        return await project_service.get_project_by_id(db, project_id)

    async def create_project(
        self,
        db: AsyncSession,
        payload: ProjectCreateRequest,
        current_admin: User,
    ) -> ProjectResponse:
        return await project_service.create_project(db, payload, current_admin)

    async def update_project(
        self,
        db: AsyncSession,
        project_id: Union[UUID, str],
        payload: ProjectUpdateRequest,
        current_admin: User,
    ) -> ProjectResponse:
        return await project_service.update_project(db, project_id, payload, current_admin)

    async def delete_project(
        self,
        db: AsyncSession,
        project_id: Union[UUID, str],
        current_admin: User,
        permanent: bool = False,
    ) -> MessageResponse:
        return await project_service.delete_project(
            db, project_id, current_admin, permanent=permanent
        )


project_handler = ProjectHandler()
