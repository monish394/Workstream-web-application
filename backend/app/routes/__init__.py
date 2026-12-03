from fastapi import APIRouter
from app.routes.auth import router as auth_router
from app.routes.users import router as users_router
from app.routes.projects import router as projects_router
from app.routes.tasks import router as tasks_router
from app.routes.statuses import router as statuses_router
from app.routes.activities import router as activities_router
from app.routes.health import router as health_router
from app.routes.analytics import router as analytics_router

api_router = APIRouter()
api_router.include_router(health_router)
api_router.include_router(auth_router)
api_router.include_router(users_router)
api_router.include_router(projects_router)
api_router.include_router(tasks_router)
api_router.include_router(statuses_router)
api_router.include_router(activities_router)
api_router.include_router(analytics_router)

__all__ = ["api_router"]

