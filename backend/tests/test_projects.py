import uuid
import pytest
from datetime import datetime, timezone, timedelta
from httpx import AsyncClient, ASGITransport
from sqlalchemy import select, delete

from app.main import app
from app.core.database import AsyncSessionLocal
from app.models.user import User
from app.models.project import Project, ProjectMember
from app.models.task import Task
from app.models.status import TaskStatus


@pytest.mark.asyncio
async def test_projects_crud_lifecycle():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Setup Admin and Member users
        admin_email = f"qa.proj.admin.{uuid.uuid4().hex[:8]}@workstream.io"
        member1_email = f"qa.proj.member1.{uuid.uuid4().hex[:8]}@workstream.io"
        member2_email = f"qa.proj.member2.{uuid.uuid4().hex[:8]}@workstream.io"

        # Register users
        await client.post("/task_management/api/v1/auth/register", json={
            "name": "Project Admin",
            "email": admin_email,
            "password": "Password123!",
        })
        await client.post("/task_management/api/v1/auth/register", json={
            "name": "Project Member One",
            "email": member1_email,
            "password": "Password123!",
        })
        await client.post("/task_management/api/v1/auth/register", json={
            "name": "Project Member Two",
            "email": member2_email,
            "password": "Password123!",
        })

        # Promote admin_email to admin in DB and get UUIDs
        async with AsyncSessionLocal() as session:
            res_admin = await session.execute(select(User).where(User.email == admin_email))
            admin_user = res_admin.scalar_one()
            admin_user.role = "admin"
            await session.commit()
            admin_id = str(admin_user.id)

            res_m1 = await session.execute(select(User).where(User.email == member1_email))
            member1_id = str(res_m1.scalar_one().id)

            res_m2 = await session.execute(select(User).where(User.email == member2_email))
            member2_id = str(res_m2.scalar_one().id)

        # Login Admin and Member
        login_admin = await client.post("/task_management/api/v1/auth/login", json={
            "email": admin_email,
            "password": "Password123!",
        })
        admin_token = login_admin.json()["access_token"]
        admin_headers = {"Authorization": f"Bearer {admin_token}"}

        login_member = await client.post("/task_management/api/v1/auth/login", json={
            "email": member1_email,
            "password": "Password123!",
        })
        member_token = login_member.json()["access_token"]
        member_headers = {"Authorization": f"Bearer {member_token}"}

        created_project_id = None

        try:
            # 2. Test POST /projects: Member forbidden
            res_forbidden = await client.post(
                "/task_management/api/v1/projects",
                json={
                    "name": "Member Project Attempt",
                    "member_ids": [admin_id, member1_id],
                },
                headers=member_headers,
            )
            assert res_forbidden.status_code == 403
            assert res_forbidden.json()["error_code"] == "ADMIN_REQUIRED"

            # 3. Test POST /projects: Name too short (< 3 chars)
            res_short_name = await client.post(
                "/task_management/api/v1/projects",
                json={
                    "name": "No",
                    "member_ids": [admin_id, member1_id],
                },
                headers=admin_headers,
            )
            assert res_short_name.status_code == 422

            # 4. Test POST /projects: Admin successfully creates project (with camelCase memberIds)
            res_create = await client.post(
                "/task_management/api/v1/projects",
                json={
                    "name": "Cloud Infrastructure Migration",
                    "description": "Migrate AWS workloads to GCP",
                    "memberIds": [admin_id, member1_id],
                },
                headers=admin_headers,
            )
            assert res_create.status_code == 201
            data = res_create.json()
            assert data["name"] == "Cloud Infrastructure Migration"
            assert data["status"] == "active"
            assert admin_id in [str(m) for m in data["member_ids"]]
            assert member1_id in [str(m) for m in data["member_ids"]]
            assert "members" in data
            assert len(data["members"]) == 2
            member_names = [m["name"] for m in data["members"]]
            assert "Project Admin" in member_names
            assert "Project Member One" in member_names
            created_project_id = data["id"]

            # 4b. Test POST /projects: Duplicate name returns 409 PROJECT_NAME_EXISTS
            res_duplicate = await client.post(
                "/task_management/api/v1/projects",
                json={
                    "name": "Cloud Infrastructure Migration",
                    "description": "Another project with duplicate name",
                    "member_ids": [admin_id, member1_id],
                },
                headers=admin_headers,
            )
            assert res_duplicate.status_code == 409
            assert res_duplicate.json()["error_code"] == "PROJECT_NAME_EXISTS"

            # 5. Test GET /projects: Both Admin and Member can access
            res_list_admin = await client.get("/task_management/api/v1/projects", headers=admin_headers)
            assert res_list_admin.status_code == 200
            assert any(p["id"] == created_project_id for p in res_list_admin.json())

            res_list_member = await client.get("/task_management/api/v1/projects", headers=member_headers)
            assert res_list_member.status_code == 200
            assert any(p["id"] == created_project_id for p in res_list_member.json())

            # Test status query parameter
            res_filtered = await client.get("/task_management/api/v1/projects?status=active", headers=admin_headers)
            assert res_filtered.status_code == 200

            # 6. Test GET /projects/{id}
            res_get = await client.get(
                f"/task_management/api/v1/projects/{created_project_id}",
                headers=member_headers,
            )
            assert res_get.status_code == 200
            assert res_get.json()["id"] == created_project_id
            assert res_get.json()["name"] == "Cloud Infrastructure Migration"

            # Test GET /projects/{id} with non-existent UUID
            fake_uuid = str(uuid.uuid4())
            res_not_found = await client.get(
                f"/task_management/api/v1/projects/{fake_uuid}",
                headers=member_headers,
            )
            assert res_not_found.status_code == 404
            assert res_not_found.json()["error_code"] == "PROJECT_NOT_FOUND"

            # 7. Test PATCH /projects/{id}: Member forbidden
            res_patch_forbidden = await client.patch(
                f"/task_management/api/v1/projects/{created_project_id}",
                json={"name": "Hacked Name"},
                headers=member_headers,
            )
            assert res_patch_forbidden.status_code == 403

            # 8. Test PATCH /projects/{id}: Admin updates name, status, and adds member2
            res_patch = await client.patch(
                f"/task_management/api/v1/projects/{created_project_id}",
                json={
                    "name": "Cloud Infrastructure Migration Q4",
                    "status": "completed",
                    "member_ids": [admin_id, member1_id, member2_id],
                },
                headers=admin_headers,
            )
            assert res_patch.status_code == 200
            patch_data = res_patch.json()
            assert patch_data["name"] == "Cloud Infrastructure Migration Q4"
            assert patch_data["status"] == "completed"
            assert member2_id in [str(m) for m in patch_data["member_ids"]]

            # 9. Test active task assignee guard on member removal:
            # Assign a task to member2 in this project
            async with AsyncSessionLocal() as session:
                # Ensure a default task status exists
                res_status = await session.execute(select(TaskStatus).limit(1))
                status_row = res_status.scalar_one_or_none()
                if not status_row:
                    status_row = TaskStatus(slug="todo", label="To Do", order_num=1, is_default=True)
                    session.add(status_row)
                    await session.flush()

                task = Task(
                    project_id=uuid.UUID(created_project_id),
                    title="Active Task for Member 2",
                    status_slug=status_row.slug,
                    priority="high",
                    assignee_id=uuid.UUID(member2_id),
                    created_by=uuid.UUID(admin_id),
                    due_date=datetime.now(timezone.utc) + timedelta(days=5),
                )
                session.add(task)
                await session.commit()
                task_id = task.id

            # Now try to remove member2 from the project while they have active assigned task
            res_blocked_removal = await client.patch(
                f"/task_management/api/v1/projects/{created_project_id}",
                json={
                    "member_ids": [admin_id, member1_id],  # member2 excluded!
                },
                headers=admin_headers,
            )
            assert res_blocked_removal.status_code == 400
            assert res_blocked_removal.json()["error_code"] == "COLLABORATOR_HAS_ACTIVE_TASKS"

            # Soft-delete or reassign the task so member2 can be safely removed or project deleted
            async with AsyncSessionLocal() as session:
                task_to_del = await session.get(Task, task_id)
                if task_to_del:
                    task_to_del.is_deleted = True
                    await session.commit()

            # 10. Test DELETE /projects/{id}: Member forbidden
            res_del_forbidden = await client.delete(
                f"/task_management/api/v1/projects/{created_project_id}",
                headers=member_headers,
            )
            assert res_del_forbidden.status_code == 403

            # 11. Test DELETE /projects/{id}: Admin soft-deletes project
            res_del = await client.delete(
                f"/task_management/api/v1/projects/{created_project_id}",
                headers=admin_headers,
            )
            assert res_del.status_code == 200
            assert res_del.json()["success"] is True

            # 12. Verify soft-deleted project returns 404
            res_verify_del = await client.get(
                f"/task_management/api/v1/projects/{created_project_id}",
                headers=admin_headers,
            )
            assert res_verify_del.status_code == 404

            # 13. Test PATCH on soft-deleted project without is_deleted=False returns 404
            res_patch_dead = await client.patch(
                f"/task_management/api/v1/projects/{created_project_id}",
                json={"name": "Still Dead Name"},
                headers=admin_headers,
            )
            assert res_patch_dead.status_code == 404

            # 14. Test PATCH with is_deleted=False successfully restores the project
            res_restore = await client.patch(
                f"/task_management/api/v1/projects/{created_project_id}",
                json={"is_deleted": False, "name": "Restored Project Name"},
                headers=admin_headers,
            )
            assert res_restore.status_code == 200
            assert res_restore.json()["name"] == "Restored Project Name"

            # 15. Verify restored project is now active and returns 200 on GET
            res_get_restored = await client.get(
                f"/task_management/api/v1/projects/{created_project_id}",
                headers=admin_headers,
            )
            assert res_get_restored.status_code == 200

            # Permanent deletion is only available after the existing soft-delete flow.
            res_permanent_active = await client.delete(
                f"/task_management/api/v1/projects/{created_project_id}?permanent=true",
                headers=admin_headers,
            )
            assert res_permanent_active.status_code == 409
            assert res_permanent_active.json()["error_code"] == "PROJECT_NOT_SOFT_DELETED"

            res_soft_delete_again = await client.delete(
                f"/task_management/api/v1/projects/{created_project_id}",
                headers=admin_headers,
            )
            assert res_soft_delete_again.status_code == 200

            res_permanent_delete = await client.delete(
                f"/task_management/api/v1/projects/{created_project_id}?permanent=true",
                headers=admin_headers,
            )
            assert res_permanent_delete.status_code == 200
            assert res_permanent_delete.json()["message"] == "Project permanently deleted."
            res_permanent_get = await client.get(
                f"/task_management/api/v1/projects/{created_project_id}",
                headers=admin_headers,
            )
            assert res_permanent_get.status_code == 404

        finally:
            # Teardown test data
            async with AsyncSessionLocal() as session:
                if created_project_id:
                    proj_uuid = uuid.UUID(created_project_id)
                    await session.execute(delete(Task).where(Task.project_id == proj_uuid))
                    await session.execute(delete(ProjectMember).where(ProjectMember.project_id == proj_uuid))
                    await session.execute(delete(Project).where(Project.id == proj_uuid))

                await session.execute(
                    delete(User).where(User.email.in_([admin_email, member1_email, member2_email]))
                )
                await session.commit()
