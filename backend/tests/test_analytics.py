import uuid
from datetime import datetime, timezone, timedelta
import pytest
from httpx import AsyncClient, ASGITransport
from sqlalchemy import select

from app.main import app
from app.core.database import AsyncSessionLocal
from app.core.redis import redis_client
from app.models.user import User


@pytest.mark.asyncio
async def test_analytics_dashboard_metrics_and_caching():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. 401 Unauthorized for unauthenticated request
        res_unauth = await client.get("/task_management/api/v1/analytics/dashboard")
        assert res_unauth.status_code == 401

        # 2. Register Admin and Member
        admin_email = f"analytics.admin.{uuid.uuid4().hex[:8]}@workstream.io"
        member_email = f"analytics.member.{uuid.uuid4().hex[:8]}@workstream.io"

        await client.post(
            "/task_management/api/v1/auth/register",
            json={"name": "Analytics Admin", "email": admin_email, "password": "Password123!"},
        )
        await client.post(
            "/task_management/api/v1/auth/register",
            json={"name": "Analytics Member", "email": member_email, "password": "Password123!"},
        )

        async with AsyncSessionLocal() as session:
            res_admin = await session.execute(select(User).where(User.email == admin_email))
            admin_user = res_admin.scalar_one()
            admin_user.role = "admin"
            await session.commit()
            admin_id = str(admin_user.id)

            res_mem = await session.execute(select(User).where(User.email == member_email))
            member_user = res_mem.scalar_one()
            member_id = str(member_user.id)

        # Logins
        res_adm_log = await client.post(
            "/task_management/api/v1/auth/login",
            json={"email": admin_email, "password": "Password123!"},
        )
        admin_headers = {"Authorization": f"Bearer {res_adm_log.json()['access_token']}"}

        res_mem_log = await client.post(
            "/task_management/api/v1/auth/login",
            json={"email": member_email, "password": "Password123!"},
        )
        member_headers = {"Authorization": f"Bearer {res_mem_log.json()['access_token']}"}

        # Clear any existing analytics cache keys before testing
        try:
            keys = await redis_client.keys("cache:analytics:*")
            if keys:
                await redis_client.delete(*keys)
        except Exception:
            pass

        # 3. Create Project
        proj_res = await client.post(
            "/task_management/api/v1/projects",
            headers=admin_headers,
            json={
                "name": f"Analytics Proj {uuid.uuid4().hex[:6]}",
                "description": "Project for testing analytics",
                "member_ids": [admin_id, member_id],
            },
        )
        assert proj_res.status_code == 201
        project_id = proj_res.json()["id"]

        # 4. Create Task 1 assigned to Member (High priority, todo)
        t1_res = await client.post(
            "/task_management/api/v1/tasks",
            headers=admin_headers,
            json={
                "project_id": project_id,
                "title": "Analytics Task 1",
                "description": "Testing task",
                "assignee_id": member_id,
                "priority": "high",
                "due_date": (datetime.now(timezone.utc) + timedelta(days=5)).isoformat(),
            },
        )
        assert t1_res.status_code == 201
        t1_id = t1_res.json()["id"]

        # 5. Create Task 2 assigned to Admin (Low priority, in-progress)
        t2_res = await client.post(
            "/task_management/api/v1/tasks",
            headers=admin_headers,
            json={
                "project_id": project_id,
                "title": "Analytics Task 2",
                "description": "Admin testing task",
                "assignee_id": admin_id,
                "priority": "low",
                "due_date": (datetime.now(timezone.utc) + timedelta(days=3)).isoformat(),
            },
        )
        assert t2_res.status_code == 201
        t2_id = t2_res.json()["id"]

        await client.patch(
            f"/task_management/api/v1/tasks/{t2_id}",
            headers=admin_headers,
            json={"status_slug": "in-progress"},
        )

        # 6. Admin queries Dashboard Analytics (Workspace-wide)
        admin_dash_res = await client.get("/task_management/api/v1/analytics/dashboard", headers=admin_headers)
        assert admin_dash_res.status_code == 200
        admin_data = admin_dash_res.json()

        assert admin_data["total_projects"] >= 1
        assert admin_data["total_tasks"] >= 2
        assert "priority_breakdown" in admin_data
        assert admin_data["priority_breakdown"]["high"] >= 1
        assert admin_data["priority_breakdown"]["low"] >= 1
        assert "status_distribution" in admin_data
        assert isinstance(admin_data["status_distribution"], list)
        dist_slugs = [s["slug"] for s in admin_data["status_distribution"]]
        assert "todo" in dist_slugs
        assert "in-progress" in dist_slugs
        assert "completed" in dist_slugs

        # 7. Member queries Dashboard Analytics (Personal scoping)
        mem_dash_res = await client.get("/task_management/api/v1/analytics/dashboard", headers=member_headers)
        assert mem_dash_res.status_code == 200
        mem_data = mem_dash_res.json()

        # Member only has Task 1 assigned (high priority, todo)
        assert mem_data["total_tasks"] == 1
        assert mem_data["todo_tasks"] == 1
        assert mem_data["in_progress_tasks"] == 0
        assert mem_data["priority_breakdown"]["high"] == 1
        assert mem_data["priority_breakdown"]["low"] == 0

        # 8. Test Project Filter: ?project_id=...
        proj_filtered_res = await client.get(
            f"/task_management/api/v1/analytics/dashboard?project_id={project_id}",
            headers=admin_headers,
        )
        assert proj_filtered_res.status_code == 200
        proj_data = proj_filtered_res.json()
        assert proj_data["total_projects"] == 1
        assert proj_data["total_tasks"] == 2

        # 9. Verify Cache Invalidation on Task Update
        # Updating task 1 to completed must invalidate cache and update stats
        await client.patch(
            f"/task_management/api/v1/tasks/{t1_id}",
            headers=admin_headers,
            json={"status_slug": "completed"},
        )

        fresh_mem_res = await client.get("/task_management/api/v1/analytics/dashboard", headers=member_headers)
        assert fresh_mem_res.status_code == 200
        fresh_mem_data = fresh_mem_res.json()
        assert fresh_mem_data["completed_tasks"] == 1
        assert fresh_mem_data["todo_tasks"] == 0
