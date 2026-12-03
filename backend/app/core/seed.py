"""
seed.py — Database seeder
Seeds:
  1. Default task statuses (todo, in-progress, completed)
  2. Single Super Admin user account (role="admin")

Run via entrypoint.sh (inside Docker) or directly:
    uv run python -m app.core.seed
"""

import asyncio
import uuid
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import AsyncSessionLocal
from app.core.security import hash_password
from app.models.user import User
from app.models.status import TaskStatus

ADMIN_NAME     = "Monish394"
ADMIN_EMAIL    = "monish@gmail.com"
ADMIN_PASSWORD = "monish@123"

DEFAULT_STATUSES = [
    {"slug": "todo",        "label": "To Do",       "color": "#6366f1", "order_num": 1, "is_default": True},
    {"slug": "in-progress", "label": "In Progress", "color": "#3b82f6", "order_num": 2, "is_default": True},
    {"slug": "completed",   "label": "Completed",   "color": "#10b981", "order_num": 3, "is_default": True},
]


async def seed_statuses(session: AsyncSession) -> None:
    """Seed the 3 default Kanban statuses if they do not already exist."""
    for data in DEFAULT_STATUSES:
        result = await session.execute(
            select(TaskStatus).where(TaskStatus.slug == data["slug"])
        )
        existing = result.scalar_one_or_none()
        if not existing:
            status = TaskStatus(**data)
            session.add(status)
            print(f"  [status] created default status: {status.slug}")
        else:
            print(f"  [status] already exists: {data['slug']}")
    await session.flush()


async def seed_admin(session: AsyncSession) -> User:
    """Seed the single super admin user if not already present."""
    result = await session.execute(
        select(User).where(User.email == ADMIN_EMAIL)
    )
    existing_admin = result.scalar_one_or_none()
    if existing_admin:
        print(f"  [user] super admin already exists ({ADMIN_EMAIL})")
        return existing_admin

    admin = User(
        id=uuid.uuid4(),
        email=ADMIN_EMAIL,
        hashed_password=hash_password(ADMIN_PASSWORD),
        name=ADMIN_NAME,
        role="admin",
        status="active",
        is_deleted=False,
    )
    session.add(admin)
    await session.flush()
    print(f"  [user] created super admin: {admin.email} / {ADMIN_PASSWORD}")
    return admin


async def run_seed() -> None:
    print("\n=== [SEED] Initializing clean database defaults ===")
    async with AsyncSessionLocal() as session:
        async with session.begin():
            # 1. Default task statuses
            await seed_statuses(session)

            # 2. Single super admin user
            await seed_admin(session)

    print("=== [SEED] Complete: Single super admin & default statuses ready ===\n")


if __name__ == "__main__":
    asyncio.run(run_seed())
