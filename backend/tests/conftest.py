import pytest
from sqlalchemy import select, delete
from app.core.database import engine, AsyncSessionLocal
from app.models.user import User
from app.models.activity import Activity
from app.models.comment import TaskComment
from app.models.task import Task
from app.models.project import Project, ProjectMember

@pytest.fixture(autouse=True)
async def cleanup_database_engine():
    yield
    # Clean up any temporary test data after every test run
    async with AsyncSessionLocal() as session:
        user_ids_res = await session.execute(
            select(User.id).where(User.email.like("%@workstream.io"))
        )
        test_user_ids = list(user_ids_res.scalars().all())

        if test_user_ids:
            await session.execute(
                delete(Activity).where(Activity.user_id.in_(test_user_ids))
            )
            await session.execute(
                delete(TaskComment).where(TaskComment.user_id.in_(test_user_ids))
            )
            await session.execute(
                delete(Task).where(
                    (Task.created_by.in_(test_user_ids)) | (Task.assignee_id.in_(test_user_ids))
                )
            )
            await session.execute(
                delete(ProjectMember).where(ProjectMember.user_id.in_(test_user_ids))
            )
            await session.execute(
                delete(Project).where(Project.created_by.in_(test_user_ids))
            )
            await session.execute(
                delete(User).where(User.id.in_(test_user_ids))
            )
            await session.commit()
    await engine.dispose()
