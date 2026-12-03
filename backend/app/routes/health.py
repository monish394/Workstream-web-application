import time
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, status
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.redis import redis_client
from app.exceptions.base import ServiceUnavailableException
from app.schemas.health import HealthCheckResponse

router = APIRouter(prefix="/health", tags=["Health"])

START_TIME = time.time()


@router.get(
    "",
    response_model=HealthCheckResponse,
    status_code=status.HTTP_200_OK,
    summary="Health check confirming DB connectivity and Redis responsiveness",
)
async def get_health(
    db: AsyncSession = Depends(get_db),
):
    """
    Confirms backend health, DB connectivity, and Redis responsiveness.
    """
    # 1. Verify PostgreSQL Database
    try:
        await db.execute(text("SELECT 1"))
        db_status = "connected"
    except Exception:
        raise ServiceUnavailableException(
            message="Database connection failed.",
            details={"database": "disconnected"},
        )

    # 2. Verify Redis
    try:
        pong = await redis_client.ping()
        if not pong:
            raise Exception("Ping returned falsy")
        redis_status = "connected"
    except Exception:
        # In test environments with per-function event loops, reconnect pool if loop changed
        try:
            await redis_client.connection_pool.disconnect()
            pong = await redis_client.ping()
            if pong:
                redis_status = "connected"
            else:
                raise Exception("Ping retry failed")
        except Exception:
            raise ServiceUnavailableException(
                message="Redis connection failed.",
                details={"redis": "disconnected"},
            )

    uptime = int(time.time() - START_TIME)
    now_iso = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")

    return HealthCheckResponse(
        status="healthy",
        database=db_status,
        redis=redis_status,
        uptime_seconds=uptime,
        timestamp=now_iso,
    )
