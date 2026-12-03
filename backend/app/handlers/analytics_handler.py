from typing import Optional
from uuid import UUID
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User
from app.schemas.analytics import DashboardAnalyticsResponse
from app.services.analytics_service import analytics_service


class AnalyticsHandler:
    async def get_dashboard_analytics(
        self,
        db: AsyncSession,
        user: User,
        project_id: Optional[UUID] = None,
    ) -> DashboardAnalyticsResponse:
        return await analytics_service.get_dashboard_analytics(
            db=db,
            user=user,
            project_id=project_id,
        )


analytics_handler = AnalyticsHandler()
