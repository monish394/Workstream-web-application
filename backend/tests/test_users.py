import uuid
import pytest
from httpx import AsyncClient, ASGITransport
from app.main import app
from app.core.database import AsyncSessionLocal
from app.models.project import Project
from app.models.user import User


@pytest.mark.asyncio
async def test_users_crud_operations():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Register an admin user and promote them
        admin_email = f"qa.admin.{uuid.uuid4().hex[:8]}@workstream.io"
        reg_admin = await client.post("/task_management/api/v1/auth/register", json={
            "name": "QA User Admin",
            "email": admin_email,
            "password": "AdminPassword123!",
        })
        assert reg_admin.status_code == 201

        # Promote user to admin in DB
        async with AsyncSessionLocal() as session:
            from sqlalchemy import select
            res = await session.execute(select(User).where(User.email == admin_email))
            admin_user = res.scalar_one()
            admin_user.role = "admin"
            await session.commit()
            admin_id = str(admin_user.id)

        # Login as Admin
        res_admin_login = await client.post("/task_management/api/v1/auth/login", json={
            "email": admin_email,
            "password": "AdminPassword123!",
        })
        admin_token = res_admin_login.json()["access_token"]
        admin_headers = {"Authorization": f"Bearer {admin_token}"}

        # 2a. Register a regular member and verify GET /users returns 403 Forbidden
        regular_member_email = f"qa.regular.{uuid.uuid4().hex[:8]}@workstream.io"
        await client.post("/task_management/api/v1/auth/register", json={
            "name": "Regular Member",
            "email": regular_member_email,
            "password": "MemberPassword123!",
        })
        res_mem_login = await client.post("/task_management/api/v1/auth/login", json={
            "email": regular_member_email,
            "password": "MemberPassword123!",
        })
        member_token = res_mem_login.json()["access_token"]
        member_headers = {"Authorization": f"Bearer {member_token}"}
        
        res_forbidden = await client.get("/task_management/api/v1/users", headers=member_headers)
        assert res_forbidden.status_code == 403
        assert res_forbidden.json()["error_code"] == "ADMIN_REQUIRED"

        # 2b. Test GET /users with Admin credentials (returns 200 OK)
        res_list = await client.get("/task_management/api/v1/users", headers=admin_headers)
        assert res_list.status_code == 200
        users_page = res_list.json()
        assert isinstance(users_page, dict)
        assert isinstance(users_page["items"], list)
        assert users_page["pagination"]["limit"] == 5
        assert users_page["pagination"]["total"] >= len(users_page["items"])
        assert isinstance(users_page["pagination"]["has_more"], bool)

        res_all_users = await client.get(
            "/task_management/api/v1/users?limit=100",
            headers=admin_headers,
        )
        assert res_all_users.status_code == 200
        assert any(
            user["email"] == admin_email for user in res_all_users.json()["items"]
        )

        res_first_page = await client.get(
            "/task_management/api/v1/users?limit=1&offset=0",
            headers=admin_headers,
        )
        res_second_page = await client.get(
            "/task_management/api/v1/users?limit=1&offset=1",
            headers=admin_headers,
        )
        assert res_first_page.status_code == 200
        assert res_second_page.status_code == 200
        first_page = res_first_page.json()
        second_page = res_second_page.json()
        assert len(first_page["items"]) == 1
        assert len(second_page["items"]) == 1
        assert first_page["items"][0]["id"] != second_page["items"][0]["id"]
        assert first_page["pagination"]["has_more"] is True
        assert second_page["pagination"]["total"] == first_page["pagination"]["total"]
        assert second_page["pagination"]["has_more"] == (
            2 < second_page["pagination"]["total"]
        )

        res_filtered_users = await client.get(
            "/task_management/api/v1/users?limit=5&role=member&search=qa.member",
            headers=admin_headers,
        )
        assert res_filtered_users.status_code == 200
        filtered_page = res_filtered_users.json()
        assert all(user["role"] == "member" for user in filtered_page["items"])
        assert all(
            "qa.member" in user["email"] for user in filtered_page["items"]
        )
        assert filtered_page["pagination"]["total"] == len(filtered_page["items"])

        res_invalid_limit = await client.get(
            "/task_management/api/v1/users?limit=0",
            headers=admin_headers,
        )
        assert res_invalid_limit.status_code == 422

        # Verify Redis caching under 'cache:users:list'
        from app.core.redis import redis_client
        cached_users_raw = await redis_client.get("cache:users:list")
        assert cached_users_raw is not None

        # 3. Test GET /users/{id}
        res_get_user = await client.get(f"/task_management/api/v1/users/{admin_id}", headers=admin_headers)
        assert res_get_user.status_code == 200
        assert res_get_user.json()["email"] == admin_email

        # 4. Invite a new member via POST /users/invite
        member_email = f"qa.member.{uuid.uuid4().hex[:8]}@workstream.io"
        res_invite = await client.post(
            "/task_management/api/v1/users/invite",
            json={"name": "Invited QA Member", "email": member_email},
            headers=admin_headers,
        )
        assert res_invite.status_code == 201
        invited_user_id = str(res_invite.json()["id"])

        # 5. Test PATCH /users/{id} (Update user name and avatar)
        res_patch = await client.patch(
            f"/task_management/api/v1/users/{invited_user_id}",
            json={"name": "Updated Member Name", "avatar": "https://example.com/avatar.png"},
            headers=admin_headers,
        )
        assert res_patch.status_code == 200
        assert res_patch.json()["name"] == "Updated Member Name"
        assert res_patch.json()["avatar"] == "https://example.com/avatar.png"

        res_permanent_active = await client.delete(
            f"/task_management/api/v1/users/{invited_user_id}?permanent=true",
            headers=admin_headers,
        )
        assert res_permanent_active.status_code == 409
        assert res_permanent_active.json()["error_code"] == "USER_NOT_SOFT_DELETED"

        # 6. Test DELETE /users/{id} (Admin deletes user)
        res_del = await client.delete(
            f"/task_management/api/v1/users/{invited_user_id}",
            headers=admin_headers,
        )
        assert res_del.status_code == 200
        assert res_del.json()["success"] is True

        # 7. Verify deleted user returns 404
        res_verify_del = await client.get(
            f"/task_management/api/v1/users/{invited_user_id}",
            headers=admin_headers,
        )
        assert res_verify_del.status_code == 404

        # 8. Test restoring the deleted member through the same PATCH endpoint
        res_restore = await client.patch(
            f"/task_management/api/v1/users/{invited_user_id}",
            json={"isDeleted": False, "status": "active"},
            headers=admin_headers,
        )
        assert res_restore.status_code == 200
        assert res_restore.json()["isDeleted"] is False
        assert res_restore.json()["status"] == "active"

        # Restoring must invalidate the cached active-user directory.
        async with AsyncSessionLocal() as session:
            from sqlalchemy import select
            from app.services.user_service import USERS_CACHE_KEY
            from app.core.redis import redis_client
            restored = await session.get(User, uuid.UUID(invited_user_id))
            assert restored.is_deleted is False
            assert restored.status == "active"
            assert await redis_client.get(USERS_CACHE_KEY) is None

        async with AsyncSessionLocal() as session:
            session.add(
                Project(
                    name=f"Member-owned project {uuid.uuid4().hex[:8]}",
                    created_by=uuid.UUID(invited_user_id),
                )
            )
            await session.commit()

        # A soft-deleted user with authored projects cannot be hard-deleted yet.
        # Preserve default soft deletion, then allow permanent deletion via the same route.
        res_soft_delete_again = await client.delete(
            f"/task_management/api/v1/users/{invited_user_id}",
            headers=admin_headers,
        )
        assert res_soft_delete_again.status_code == 200

        res_permanent_blocked = await client.delete(
            f"/task_management/api/v1/users/{invited_user_id}?permanent=true",
            headers=admin_headers,
        )
        assert res_permanent_blocked.status_code == 409
        assert res_permanent_blocked.json()["error_code"] == "USER_HAS_CREATED_CONTENT"

        async with AsyncSessionLocal() as session:
            created_project = await session.execute(
                select(Project).where(
                    Project.created_by == uuid.UUID(invited_user_id)
                )
            )
            await session.delete(created_project.scalar_one())
            await session.commit()

        res_permanent_delete = await client.delete(
            f"/task_management/api/v1/users/{invited_user_id}?permanent=true",
            headers=admin_headers,
        )
        assert res_permanent_delete.status_code == 200
        assert "permanently deleted" in res_permanent_delete.json()["message"]

        async with AsyncSessionLocal() as session:
            deleted_user = await session.get(User, uuid.UUID(invited_user_id))
            assert deleted_user is None

        # Teardown: Clean up temporary test users so DB remains clean
        async with AsyncSessionLocal() as session:
            from sqlalchemy import delete
            await session.execute(
                delete(User).where(User.email.in_([admin_email, regular_member_email, member_email]))
            )
            await session.commit()
