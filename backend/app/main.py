import os
import time
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Depends, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db, engine
from app.core.redis import redis_client
from app.core.init_db import init_db
from app.core.logging import setup_logging, logger
from app.exceptions import AppException, app_exception_handler
from app.routes import api_router

# Initialize structured logging
setup_logging()


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    logger.info(f"Starting {settings.PROJECT_NAME} v{settings.VERSION}...")

    # Check PostgreSQL connection & ensure baseline initialization
    try:
        async with engine.begin() as conn:
            await conn.execute(text("SELECT 1"))
        logger.info("[SUCCESS] PostgreSQL connection verified!")
        await init_db()
        logger.info("[SUCCESS] Database schema initialized and default statuses seeded!")
    except Exception as e:
        logger.error(f"[ERROR] PostgreSQL connection / init failed: {e}")

    # Check Redis connection
    try:
        pong = await redis_client.ping()
        if pong:
            logger.info("[SUCCESS] Redis connection verified!")
    except Exception as e:
        logger.error(f"[ERROR] Redis connection failed: {e}")

    yield

    # Shutdown
    logger.info("Shutting down backend services...")
    await engine.dispose()
    await redis_client.close()


# Application Instance
app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

# Centralized Error Response Handler
app.add_exception_handler(AppException, app_exception_handler)

# Serve static assets (used by server-rendered invite templates)
static_dir = os.path.join(os.path.dirname(__file__), "static")
if os.path.isdir(static_dir):
    app.mount("/static", StaticFiles(directory=static_dir), name="static")

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        settings.APP_URL.rstrip("/"),
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)



@app.middleware("http")
async def log_requests_middleware(request: Request, call_next):
    start_time = time.perf_counter()
    response = await call_next(request)
    duration_ms = (time.perf_counter() - start_time) * 1000

    client_ip = request.client.host if request.client else "127.0.0.1"
    status_code = response.status_code

    # Colorize status codes for instant visual feedback
    if status_code < 400:
        status_label = f"\033[32m{status_code}\033[0m"
    elif status_code < 500:
        status_label = f"\033[33m{status_code}\033[0m"
    else:
        status_label = f"\033[31m{status_code}\033[0m"

    http_logger = logging.getLogger("workstream.http")
    http_logger.info(
        f"{request.method:<6} {request.url.path:<38} | {status_label} | {duration_ms:>6.2f}ms | ip={client_ip}"
    )
    return response


from app.routes.health import get_health

@app.get("/health", include_in_schema=False)
async def root_health(db: AsyncSession = Depends(get_db)):
    return await get_health(db)



app.include_router(api_router, prefix=settings.API_V1_STR)
