from typing import List, Union
from uuid import UUID
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User
from app.schemas.auth import MessageResponse
from app.schemas.status import StatusCreateRequest, StatusReorderRequest, StatusResponse
from app.services.status_service import status_service


class StatusHandler:
    async def get_all_statuses(
        self,
        db: AsyncSession,
        project_id: str | None = None,
        include_all: bool = False,
    ) -> List[StatusResponse]:
        return await status_service.get_all_statuses(db, project_id=project_id, include_all=include_all)

    async def create_status(
        self,
        db: AsyncSession,
        payload: StatusCreateRequest,
        current_admin: User,
    ) -> StatusResponse:
        return await status_service.create_status(db, payload, current_admin)

    async def delete_status(
        self,
        db: AsyncSession,
        status_id: Union[UUID, str],
        project_id: str | None,
        current_admin: User,
    ) -> MessageResponse:
        return await status_service.delete_status(db, status_id, current_admin, project_id)

    async def reorder_statuses(
        self,
        db: AsyncSession,
        payload: StatusReorderRequest,
        current_admin: User,
    ) -> List[StatusResponse]:
        return await status_service.reorder_statuses(db, payload, current_admin)


status_handler = StatusHandler()
