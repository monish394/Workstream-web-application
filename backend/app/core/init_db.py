from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import engine, AsyncSessionLocal
from app.models import Base, Project, TaskStatus

DEFAULT_STATUSES = [
    {
        "slug": "todo",
        "label": "To Do",
        "color": "#6366f1",
        "order_num": 1,
        "is_default": True,
    },
    {
        "slug": "in-progress",
        "label": "In Progress",
        "color": "#3b82f6",
        "order_num": 2,
        "is_default": True,
    },
    {
        "slug": "completed",
        "label": "Completed",
        "color": "#10b981",
        "order_num": 3,
        "is_default": True,
    },
]

async def init_db():
    # Create all tables if they don't exist
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    # Seed default task statuses if not present
    async with AsyncSessionLocal() as session:
        for status_data in DEFAULT_STATUSES:
            query = select(TaskStatus).where(TaskStatus.slug == status_data["slug"])
            result = await session.execute(query)
            existing = result.scalar_one_or_none()
            if not existing:
                new_status = TaskStatus(**status_data)
                session.add(new_status)
        await session.commit()

        projects = (await session.execute(select(Project))).scalars().all()
        from app.services.status_service import ensure_project_statuses
        for project in projects:
            await ensure_project_statuses(session, project.id)
