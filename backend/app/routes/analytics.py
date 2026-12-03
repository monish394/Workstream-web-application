from typing import Optional
from uuid import UUID
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user
from app.handlers.analytics_handler import analytics_handler
from app.models.user import User
from app.schemas.analytics import DashboardAnalyticsResponse

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get(
    "/dashboard",
    response_model=DashboardAnalyticsResponse,
    status_code=status.HTTP_200_OK,
    summary="Retrieve analytics dashboard summary metrics",
)
async def get_dashboard_analytics(
    project_id: Optional[UUID] = Query(None, alias="project_id", description="Optional filter scoping metrics to a specific project"),
    project_id_camel: Optional[UUID] = Query(None, alias="projectId", include_in_schema=False),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Retrieves unified dashboard analytics metrics for charts and cards:
    - Admin: Workspace-wide stats or scoped to project.
    - Member: Scoped to tasks assigned to them or project.
    - Caches results in Redis with a 5-minute TTL.
    """
    effective_project_id = project_id or project_id_camel
    return await analytics_handler.get_dashboard_analytics(
        db=db,
        user=current_user,
        project_id=effective_project_id,
    )
