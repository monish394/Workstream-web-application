import json
import logging
from typing import Optional
from uuid import UUID
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.redis import redis_client
from app.dao.analytics_dao import analytics_dao
from app.models.user import User
from app.schemas.analytics import DashboardAnalyticsResponse

logger = logging.getLogger("workstream.analytics")

ANALYTICS_CACHE_TTL = 300  # 5 minutes (user requested 3-5 minutes)


class AnalyticsService:
    def _build_cache_key(self, user: User, project_id: Optional[UUID] = None) -> str:
        is_admin = str(user.role).strip().lower() == "admin"
        scope = f"admin:{project_id or 'all'}" if is_admin else f"user:{user.id}:{project_id or 'all'}"
        return f"cache:analytics:{scope}"

    async def get_dashboard_analytics(
        self,
        db: AsyncSession,
        user: User,
        project_id: Optional[UUID] = None,
    ) -> DashboardAnalyticsResponse:
        cache_key = self._build_cache_key(user, project_id)

        # 1. Check Redis Cache
        try:
            cached_data = await redis_client.get(cache_key)
            if cached_data:
                logger.debug("Analytics cache HIT for key=%s", cache_key)
                parsed = json.loads(cached_data)
                return DashboardAnalyticsResponse.model_validate(parsed)
        except Exception as e:
            logger.warning("Redis error reading analytics cache: %s", str(e))

        logger.debug("Analytics cache MISS for key=%s, computing stats from DB", cache_key)

        # 2. Compute from DB
        analytics = await analytics_dao.get_dashboard_analytics(db, user, project_id)

        # 3. Store in Redis with 5-minute TTL
        try:
            serialized = analytics.model_dump_json()
            await redis_client.set(cache_key, serialized, ex=ANALYTICS_CACHE_TTL)
        except Exception as e:
            logger.warning("Redis error saving analytics cache: %s", str(e))

        return analytics


analytics_service = AnalyticsService()
