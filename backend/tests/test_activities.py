import uuid
import pytest
from httpx import AsyncClient, ASGITransport
from sqlalchemy import select

from app.main import app
from app.core.database import AsyncSessionLocal
from app.models.user import User


@pytest.mark.asyncio
async def test_activities_feed_and_mark_read():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. 401 Unauthorized for unauthenticated request
        res_unauth = await client.get("/task_management/api/v1/activities")
        assert res_unauth.status_code == 401

        # 2. Register Admin and Member
        admin_email = f"act.admin.{uuid.uuid4().hex[:8]}@workstream.io"
        member_email = f"act.member.{uuid.uuid4().hex[:8]}@workstream.io"

        await client.post(
            "/task_management/api/v1/auth/register",
            json={"name": "Activity Admin", "email": admin_email, "password": "Password123!"},
        )
        await client.post(
            "/task_management/api/v1/auth/register",
            json={"name": "Activity Member", "email": member_email, "password": "Password123!"},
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

        # 3. Admin creates project with member
        proj_res = await client.post(
            "/task_management/api/v1/projects",
            headers=admin_headers,
            json={
                "name": f"Act Proj {uuid.uuid4().hex[:6]}",
                "description": "Activity test project",
                "member_ids": [admin_id, member_id],
            },
        )
        assert proj_res.status_code == 201
        project_id = proj_res.json()["id"]

        # 4. Admin creates task assigned to Member (Generates notification 1)
        task_res = await client.post(
            "/task_management/api/v1/tasks",
            headers=admin_headers,
            json={
                "project_id": project_id,
                "title": "Notification Integration Task",
                "description": "Task to test notifications",
                "assignee_id": member_id,
                "priority": "high",
            },
        )
        assert task_res.status_code == 201
        task_id = task_res.json()["id"]

        # 5. Admin updates status to in-progress (Generates notification 2)
        patch_res = await client.patch(
            f"/task_management/api/v1/tasks/{task_id}",
            headers=admin_headers,
            json={"status_slug": "in-progress"},
        )
        assert patch_res.status_code == 200

        # 6. Member checks personal feed
        mem_act_res = await client.get("/task_management/api/v1/activities", headers=member_headers)
        assert mem_act_res.status_code == 200
        mem_activities = mem_act_res.json()
        assert len(mem_activities) >= 2
        # Verify schema
        first_act = mem_activities[0]
        assert "id" in first_act
        assert "user_id" in first_act
        assert first_act["user_id"] == member_id
        assert "type" in first_act
        assert "message" in first_act
        assert "is_read" in first_act
        assert first_act["is_read"] is False

        # Filter unread_only=true
        unread_res = await client.get("/task_management/api/v1/activities?unread_only=true", headers=member_headers)
        assert unread_res.status_code == 200
        assert len(unread_res.json()) >= 2

        # 7. Negative test: 404 on non-existent activity
        fake_uuid = str(uuid.uuid4())
        fake_read_res = await client.patch(
            f"/task_management/api/v1/activities/read?activity_id={fake_uuid}",
            headers=member_headers,
        )
        assert fake_read_res.status_code == 404
        assert fake_read_res.json()["error_code"] == "ACTIVITY_NOT_FOUND"

        # 8. Mark single activity as read
        act_to_read = mem_activities[0]["id"]
        mark_single_res = await client.patch(
            f"/task_management/api/v1/activities/read?activity_id={act_to_read}",
            headers=member_headers,
        )
        assert mark_single_res.status_code == 200
        assert mark_single_res.json()["success"] is True

        # Verify only 1 remains unread
        unread_after_res = await client.get("/task_management/api/v1/activities?unread_only=true", headers=member_headers)
        assert len(unread_after_res.json()) == len(mem_activities) - 1

        # 9. Mark all remaining as read
        mark_all_res = await client.patch(
            "/task_management/api/v1/activities/read?all=true",
            headers=member_headers,
        )
        assert mark_all_res.status_code == 200
        assert mark_all_res.json()["success"] is True

        # Verify 0 unread
        unread_zero_res = await client.get("/task_management/api/v1/activities?unread_only=true", headers=member_headers)
        assert len(unread_zero_res.json()) == 0

        # 10. Admin can inspect workspace or specific user
        admin_inspect_user = await client.get(
            f"/task_management/api/v1/activities?user_id={member_id}",
            headers=admin_headers,
        )
        assert admin_inspect_user.status_code == 200
        assert len(admin_inspect_user.json()) >= 2
