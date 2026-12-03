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
from app.models.comment import TaskComment
from app.models.status import TaskStatus
from app.models.activity import Activity


@pytest.mark.asyncio
async def test_tasks_get_and_post():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Setup Admin, Member, and Outsider users
        admin_email = f"qa.task.admin.{uuid.uuid4().hex[:8]}@workstream.io"
        member_email = f"qa.task.member.{uuid.uuid4().hex[:8]}@workstream.io"
        outsider_email = f"qa.task.outsider.{uuid.uuid4().hex[:8]}@workstream.io"

        await client.post("/task_management/api/v1/auth/register", json={
            "name": "Task Admin",
            "email": admin_email,
            "password": "Password123!",
        })
        await client.post("/task_management/api/v1/auth/register", json={
            "name": "Task Member",
            "email": member_email,
            "password": "Password123!",
        })
        await client.post("/task_management/api/v1/auth/register", json={
            "name": "Task Outsider",
            "email": outsider_email,
            "password": "Password123!",
        })

        async with AsyncSessionLocal() as session:
            # Promote admin
            res_admin = await session.execute(select(User).where(User.email == admin_email))
            admin_user = res_admin.scalar_one()
            admin_user.role = "admin"
            await session.commit()
            admin_id = str(admin_user.id)

            res_mem = await session.execute(select(User).where(User.email == member_email))
            member_id = str(res_mem.scalar_one().id)

            res_out = await session.execute(select(User).where(User.email == outsider_email))
            outsider_id = str(res_out.scalar_one().id)

            # Ensure 'todo' status exists
            res_status = await session.execute(select(TaskStatus).where(TaskStatus.slug == "todo"))
            if not res_status.scalar_one_or_none():
                session.add(TaskStatus(slug="todo", label="To Do", order_num=1, is_default=True))
                await session.commit()

        # Login users
        res_admin_login = await client.post("/task_management/api/v1/auth/login", json={
            "email": admin_email,
            "password": "Password123!",
        })
        admin_token = res_admin_login.json()["access_token"]
        admin_headers = {"Authorization": f"Bearer {admin_token}"}

        res_mem_login = await client.post("/task_management/api/v1/auth/login", json={
            "email": member_email,
            "password": "Password123!",
        })
        member_token = res_mem_login.json()["access_token"]
        member_headers = {"Authorization": f"Bearer {member_token}"}

        # 2. Admin creates a project
        res_proj = await client.post(
            "/task_management/api/v1/projects",
            json={
                "name": f"Task Test Project {uuid.uuid4().hex[:6]}",
                "member_ids": [admin_id, member_id],
            },
            headers=admin_headers,
        )
        assert res_proj.status_code == 201
        project_id = res_proj.json()["id"]

        created_task_id = None
        try:
            # 3. Test POST /tasks: Member forbidden
            res_forbidden = await client.post(
                "/task_management/api/v1/tasks",
                json={
                    "project_id": project_id,
                    "title": "Member Attempt",
                    "status_slug": "todo",
                    "priority": "medium",
                },
                headers=member_headers,
            )
            assert res_forbidden.status_code == 403
            assert res_forbidden.json()["error_code"] == "ADMIN_REQUIRED"

            # 4. Test POST /tasks: Validation error (title too short)
            res_short = await client.post(
                "/task_management/api/v1/tasks",
                json={
                    "project_id": project_id,
                    "title": "No",
                    "status_slug": "todo",
                },
                headers=admin_headers,
            )
            assert res_short.status_code == 422

            # 5. Test POST /tasks: Project not found
            fake_project_id = str(uuid.uuid4())
            res_no_proj = await client.post(
                "/task_management/api/v1/tasks",
                json={
                    "project_id": fake_project_id,
                    "title": "Valid Task Title",
                    "status_slug": "todo",
                },
                headers=admin_headers,
            )
            assert res_no_proj.status_code == 404
            assert res_no_proj.json()["error_code"] == "PROJECT_NOT_FOUND"

            # 6. Test POST /tasks: Assignee not found
            fake_assignee_id = str(uuid.uuid4())
            res_no_assignee = await client.post(
                "/task_management/api/v1/tasks",
                json={
                    "project_id": project_id,
                    "title": "Valid Task Title",
                    "status_slug": "todo",
                    "assignee_id": fake_assignee_id,
                },
                headers=admin_headers,
            )
            assert res_no_assignee.status_code == 404
            assert res_no_assignee.json()["error_code"] == "ASSIGNEE_NOT_FOUND"

            # 6b. Test POST /tasks: Assignee exists but is NOT a member of this project
            res_not_member = await client.post(
                "/task_management/api/v1/tasks",
                json={
                    "project_id": project_id,
                    "title": "Valid Task Title",
                    "status_slug": "todo",
                    "assignee_id": outsider_id,
                },
                headers=admin_headers,
            )
            assert res_not_member.status_code == 400
            assert res_not_member.json()["error_code"] == "ASSIGNEE_NOT_IN_PROJECT"

            # 7. Test POST /tasks: Admin successfully creates task
            res_create = await client.post(
                "/task_management/api/v1/tasks",
                json={
                    "projectId": project_id,
                    "title": "Configure Redis Cache",
                    "description": "Setup TTL for refresh tokens and sliding rate limiter",
                    "status": "todo",
                    "priority": "high",
                    "assigneeId": member_id,
                    "tags": ["backend", "redis"],
                },
                headers=admin_headers,
            )
            assert res_create.status_code == 201
            task_data = res_create.json()
            scoped_todo_slug = f"todo-{uuid.UUID(project_id).hex[:8]}"
            assert task_data["title"] == "Configure Redis Cache"
            assert task_data["status_slug"] == scoped_todo_slug
            assert task_data["status"] == scoped_todo_slug
            assert task_data["priority"] == "high"
            assert task_data["assignee_id"] == member_id
            assert task_data["tags"] == ["backend", "redis"]
            created_task_id = task_data["id"]
            async with AsyncSessionLocal() as session:
                stored_task_result = await session.execute(
                    select(Task).where(Task.id == uuid.UUID(created_task_id))
                )
                stored_task = stored_task_result.scalar_one()
                assert stored_task.tags == ["backend", "redis"]

            # 7b. Test POST /tasks: Duplicate title within same project rejected (409)
            res_dup_title = await client.post(
                "/task_management/api/v1/tasks",
                json={
                    "project_id": project_id,
                    "title": "Configure Redis Cache",
                    "status_slug": "todo",
                    "priority": "low",
                },
                headers=admin_headers,
            )
            assert res_dup_title.status_code == 409
            assert res_dup_title.json()["error_code"] == "TASK_TITLE_EXISTS"

            # Verify Activity notification created for assignee
            async with AsyncSessionLocal() as session:
                res_act = await session.execute(
                    select(Activity).where(
                        Activity.user_id == uuid.UUID(member_id),
                        Activity.type == "task_assigned",
                    )
                )
                activity = res_act.scalar_one_or_none()
                assert activity is not None
                assert "Configure Redis Cache" in activity.message

            # 8. Test GET /tasks: Both Admin and Member can access
            res_list_admin = await client.get("/task_management/api/v1/tasks", headers=admin_headers)
            assert res_list_admin.status_code == 200
            assert any(t["id"] == created_task_id for t in res_list_admin.json())

            res_list_member = await client.get("/task_management/api/v1/tasks", headers=member_headers)
            assert res_list_member.status_code == 200
            assert any(t["id"] == created_task_id for t in res_list_member.json())

            # 9. Test GET /tasks with filters
            # By project_id
            res_by_proj = await client.get(f"/task_management/api/v1/tasks?project_id={project_id}", headers=member_headers)
            assert res_by_proj.status_code == 200
            assert all(t["project_id"] == project_id for t in res_by_proj.json())

            # By priority
            res_by_priority = await client.get("/task_management/api/v1/tasks?priority=high", headers=member_headers)
            assert res_by_priority.status_code == 200
            assert all(t["priority"] == "high" for t in res_by_priority.json())

            # By search
            res_by_search = await client.get("/task_management/api/v1/tasks?search=Redis", headers=member_headers)
            assert res_by_search.status_code == 200
            assert any(t["id"] == created_task_id for t in res_by_search.json())

            # 10. Test GET /tasks/{task_id}: View task details
            res_get_single = await client.get(f"/task_management/api/v1/tasks/{created_task_id}", headers=member_headers)
            assert res_get_single.status_code == 200
            single_data = res_get_single.json()
            assert single_data["id"] == created_task_id
            assert single_data["title"] == "Configure Redis Cache"
            assert isinstance(single_data["comments"], list)

            # Test GET /tasks/{task_id}: Not found
            res_get_404 = await client.get(f"/task_management/api/v1/tasks/{uuid.uuid4()}", headers=member_headers)
            assert res_get_404.status_code == 404
            assert res_get_404.json()["error_code"] == "TASK_NOT_FOUND"

            # 11. Test PATCH /tasks/{task_id}: Update task status and priority
            res_patch = await client.patch(
                f"/task_management/api/v1/tasks/{created_task_id}",
                json={
                    "status_slug": "todo",
                    "priority": "low",
                    "description": "Updated description",
                    "tags": ["bug", "regression"],
                },
                headers=member_headers,
            )
            assert res_patch.status_code == 200
            patch_data = res_patch.json()
            assert patch_data["priority"] == "low"
            assert patch_data["description"] == "Updated description"
            assert patch_data["tags"] == ["bug", "regression"]
            async with AsyncSessionLocal() as session:
                stored_task_result = await session.execute(
                    select(Task).where(Task.id == uuid.UUID(created_task_id))
                )
                stored_task = stored_task_result.scalar_one()
                assert stored_task.tags == ["bug", "regression"]

            # Test PATCH /tasks/{task_id}: Invalid status transition
            res_patch_invalid = await client.patch(
                f"/task_management/api/v1/tasks/{created_task_id}",
                json={"status_slug": "non-existent-status-xyz"},
                headers=member_headers,
            )
            assert res_patch_invalid.status_code == 400
            assert res_patch_invalid.json()["error_code"] == "INVALID_STATUS_TRANSITION"

            # 12. Test DELETE /tasks/{task_id}: Member forbidden
            res_del_forbidden = await client.delete(
                f"/task_management/api/v1/tasks/{created_task_id}",
                headers=member_headers,
            )
            assert res_del_forbidden.status_code == 403
            assert res_del_forbidden.json()["error_code"] == "ADMIN_REQUIRED"

            # 13. Test DELETE /tasks/{task_id}: Admin soft-deletes task
            res_del = await client.delete(
                f"/task_management/api/v1/tasks/{created_task_id}",
                headers=admin_headers,
            )
            assert res_del.status_code == 200
            assert res_del.json()["success"] is True
            assert res_del.json()["message"] == "Task deleted successfully."

            # Verify deleted task is no longer returned in GET /tasks/{id} (404)
            res_after_del = await client.get(
                f"/task_management/api/v1/tasks/{created_task_id}",
                headers=admin_headers,
            )
            assert res_after_del.status_code == 404
            assert res_after_del.json()["error_code"] == "TASK_NOT_FOUND"

            # 14. Test PATCH /tasks/{task_id} with is_deleted=False: Restores task
            res_restore = await client.patch(
                f"/task_management/api/v1/tasks/{created_task_id}",
                json={"is_deleted": False},
                headers=admin_headers,
            )
            assert res_restore.status_code == 200

            # Verify restored task can be fetched again
            res_restored_get = await client.get(
                f"/task_management/api/v1/tasks/{created_task_id}",
                headers=member_headers,
            )
            assert res_restored_get.status_code == 200
            assert res_restored_get.json()["id"] == created_task_id

            # Permanent deletion is only available after the existing soft-delete flow.
            res_permanent_active = await client.delete(
                f"/task_management/api/v1/tasks/{created_task_id}?permanent=true",
                headers=admin_headers,
            )
            assert res_permanent_active.status_code == 409
            assert res_permanent_active.json()["error_code"] == "TASK_NOT_SOFT_DELETED"

            res_soft_delete_again = await client.delete(
                f"/task_management/api/v1/tasks/{created_task_id}",
                headers=admin_headers,
            )
            assert res_soft_delete_again.status_code == 200

            res_permanent_delete = await client.delete(
                f"/task_management/api/v1/tasks/{created_task_id}?permanent=true",
                headers=admin_headers,
            )
            assert res_permanent_delete.status_code == 200
            assert res_permanent_delete.json()["message"] == "Task permanently deleted."
            res_permanent_get = await client.get(
                f"/task_management/api/v1/tasks/{created_task_id}",
                headers=admin_headers,
            )
            assert res_permanent_get.status_code == 404

        finally:
            # Teardown test data
            async with AsyncSessionLocal() as session:
                if created_task_id:
                    await session.execute(delete(Task).where(Task.id == uuid.UUID(created_task_id)))
                if project_id:
                    p_uuid = uuid.UUID(project_id)
                    await session.execute(delete(ProjectMember).where(ProjectMember.project_id == p_uuid))
                    await session.execute(delete(Project).where(Project.id == p_uuid))
                await session.execute(
                    delete(Activity).where(Activity.user_id.in_([uuid.UUID(admin_id), uuid.UUID(member_id), uuid.UUID(outsider_id)]))
                )
                await session.execute(
                    delete(User).where(User.email.in_([admin_email, member_email, outsider_email]))
                )
                await session.commit()


@pytest.mark.asyncio
async def test_task_comments():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin_email = f"qa.comm.admin.{uuid.uuid4().hex[:8]}@workstream.io"
        assignee_email = f"qa.comm.assignee.{uuid.uuid4().hex[:8]}@workstream.io"
        other_member_email = f"qa.comm.other.{uuid.uuid4().hex[:8]}@workstream.io"

        for em, nm in [
            (admin_email, "Admin User"),
            (assignee_email, "Assignee User"),
            (other_member_email, "Other Member User"),
        ]:
            await client.post(
                "/task_management/api/v1/auth/register",
                json={"name": nm, "email": em, "password": "Password123!"},
            )

        async with AsyncSessionLocal() as session:
            res_admin = await session.execute(select(User).where(User.email == admin_email))
            admin_user = res_admin.scalar_one()
            admin_user.role = "admin"
            await session.commit()
            admin_id = str(admin_user.id)

            res_ass = await session.execute(select(User).where(User.email == assignee_email))
            assignee_id = str(res_ass.scalar_one().id)

            res_oth = await session.execute(select(User).where(User.email == other_member_email))
            other_id = str(res_oth.scalar_one().id)

        # Logins
        res_adm_log = await client.post(
            "/task_management/api/v1/auth/login",
            json={"email": admin_email, "password": "Password123!"},
        )
        admin_headers = {"Authorization": f"Bearer {res_adm_log.json()['access_token']}"}

        res_ass_log = await client.post(
            "/task_management/api/v1/auth/login",
            json={"email": assignee_email, "password": "Password123!"},
        )
        assignee_headers = {"Authorization": f"Bearer {res_ass_log.json()['access_token']}"}

        res_oth_log = await client.post(
            "/task_management/api/v1/auth/login",
            json={"email": other_member_email, "password": "Password123!"},
        )
        other_headers = {"Authorization": f"Bearer {res_oth_log.json()['access_token']}"}

        # Create Project & Task
        res_proj = await client.post(
            "/task_management/api/v1/projects",
            json={
                "name": f"Comment Test Project {uuid.uuid4().hex[:6]}",
                "member_ids": [admin_id, assignee_id, other_id],
            },
            headers=admin_headers,
        )
        project_id = res_proj.json()["id"]

        res_task = await client.post(
            "/task_management/api/v1/tasks",
            json={
                "project_id": project_id,
                "title": f"Comment Test Task {uuid.uuid4().hex[:6]}",
                "assignee_id": assignee_id,
                "status_slug": "todo",
                "priority": "high",
            },
            headers=admin_headers,
        )
        task_id = res_task.json()["id"]

        other_comment_id = None
        admin_comment_id = None

        try:
            # 1. Other member (not assignee) posts comment - should succeed (any user can comment)
            res_c1 = await client.post(
                f"/task_management/api/v1/tasks/{task_id}/comments",
                json={"content": "Database migrations verified in staging environment."},
                headers=other_headers,
            )
            assert res_c1.status_code == 201
            c1_data = res_c1.json()
            assert c1_data["task_id"] == task_id
            assert c1_data["user_id"] == other_id
            assert c1_data["author_name"] == "Other Member User"
            assert c1_data["author_role"] == "member"
            assert c1_data["content"] == "Database migrations verified in staging environment."
            other_comment_id = c1_data["id"]

            # 2. Check activity notification was dispatched to task assignee
            async with AsyncSessionLocal() as session:
                res_act = await session.execute(
                    select(Activity).where(
                        Activity.user_id == uuid.UUID(assignee_id),
                        Activity.type == "task_comment",
                    )
                )
                activities = res_act.scalars().all()
                assert len(activities) >= 1
                assert "Other Member User commented on task" in activities[0].message

            # 3. Post empty comment -> 422 EMPTY_COMMENT
            res_empty = await client.post(
                f"/task_management/api/v1/tasks/{task_id}/comments",
                json={"content": "    "},
                headers=other_headers,
            )
            assert res_empty.status_code == 422
            assert res_empty.json()["error_code"] == "EMPTY_COMMENT"

            # 4. Post comment on non-existent task -> 404 TASK_NOT_FOUND
            fake_task_id = str(uuid.uuid4())
            res_c_fake = await client.post(
                f"/task_management/api/v1/tasks/{fake_task_id}/comments",
                json={"content": "Valid comment"},
                headers=other_headers,
            )
            assert res_c_fake.status_code == 404
            assert res_c_fake.json()["error_code"] == "TASK_NOT_FOUND"

            # 5. Admin posts comment
            res_c2 = await client.post(
                f"/task_management/api/v1/tasks/{task_id}/comments",
                json={"content": "Admin review completed. Approved."},
                headers=admin_headers,
            )
            assert res_c2.status_code == 201
            assert res_c2.json()["author_role"] == "admin"
            admin_comment_id = res_c2.json()["id"]

            # 6. Verify task detail returns threaded comments
            res_detail = await client.get(
                f"/task_management/api/v1/tasks/{task_id}",
                headers=assignee_headers,
            )
            assert res_detail.status_code == 200
            task_comments = res_detail.json()["comments"]
            assert len(task_comments) == 2
            comment_ids = [c["id"] for c in task_comments]
            assert other_comment_id in comment_ids
            assert admin_comment_id in comment_ids

            # 7. Assignee tries to delete other member's comment -> 403 UNAUTHORIZED_COMMENT_DELETION
            res_del_unauth = await client.delete(
                f"/task_management/api/v1/tasks/{task_id}/comments/{other_comment_id}",
                headers=assignee_headers,
            )
            assert res_del_unauth.status_code == 403
            assert res_del_unauth.json()["error_code"] == "UNAUTHORIZED_COMMENT_DELETION"

            # 8. Delete non-existent comment -> 404 COMMENT_NOT_FOUND
            fake_comment_id = str(uuid.uuid4())
            res_del_fake = await client.delete(
                f"/task_management/api/v1/tasks/{task_id}/comments/{fake_comment_id}",
                headers=admin_headers,
            )
            assert res_del_fake.status_code == 404
            assert res_del_fake.json()["error_code"] == "COMMENT_NOT_FOUND"

            # 9. Other member deletes their own comment -> 200
            res_del_own = await client.delete(
                f"/task_management/api/v1/tasks/{task_id}/comments/{other_comment_id}",
                headers=other_headers,
            )
            assert res_del_own.status_code == 200
            assert res_del_own.json()["message"] == "Comment deleted successfully."

            # 10. Admin deletes remaining comment -> 200
            res_del_admin = await client.delete(
                f"/task_management/api/v1/tasks/{task_id}/comments/{admin_comment_id}",
                headers=admin_headers,
            )
            assert res_del_admin.status_code == 200
            assert res_del_admin.json()["message"] == "Comment deleted successfully."

            # 11. Verify task detail has no deleted comments
            res_detail_after = await client.get(
                f"/task_management/api/v1/tasks/{task_id}",
                headers=admin_headers,
            )
            assert res_detail_after.status_code == 200
            assert len(res_detail_after.json()["comments"]) == 0

        finally:
            async with AsyncSessionLocal() as session:
                if task_id:
                    t_uuid = uuid.UUID(task_id)
                    await session.execute(delete(TaskComment).where(TaskComment.task_id == t_uuid))
                    await session.execute(delete(Task).where(Task.id == t_uuid))
                if project_id:
                    p_uuid = uuid.UUID(project_id)
                    await session.execute(delete(ProjectMember).where(ProjectMember.project_id == p_uuid))
                    await session.execute(delete(Project).where(Project.id == p_uuid))
                await session.execute(
                    delete(Activity).where(
                        Activity.user_id.in_([uuid.UUID(admin_id), uuid.UUID(assignee_id), uuid.UUID(other_id)])
                    )
                )
                await session.execute(
                    delete(User).where(User.email.in_([admin_email, assignee_email, other_member_email]))
                )
                await session.commit()
