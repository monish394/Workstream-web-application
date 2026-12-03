import uuid
import pytest
from httpx import AsyncClient, ASGITransport
from sqlalchemy import select, delete

from app.main import app
from app.core.database import AsyncSessionLocal
from app.core.init_db import DEFAULT_STATUSES
from app.models.user import User
from app.models.status import TaskStatus
from app.models.project import Project
from app.services.status_service import ensure_project_statuses


@pytest.mark.asyncio
async def test_task_statuses_crud():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin_email = f"qa.status.admin.{uuid.uuid4().hex[:8]}@workstream.io"
        member_email = f"qa.status.member.{uuid.uuid4().hex[:8]}@workstream.io"

        await client.post(
            "/task_management/api/v1/auth/register",
            json={"name": "Status Admin", "email": admin_email, "password": "Password123!"},
        )
        await client.post(
            "/task_management/api/v1/auth/register",
            json={"name": "Status Member", "email": member_email, "password": "Password123!"},
        )

        async with AsyncSessionLocal() as session:
            res_admin = await session.execute(select(User).where(User.email == admin_email))
            admin_user = res_admin.scalar_one()
            admin_user.role = "admin"
            for status_data in DEFAULT_STATUSES:
                status_result = await session.execute(
                    select(TaskStatus).where(
                        TaskStatus.slug == status_data["slug"],
                        TaskStatus.project_id.is_(None),
                    )
                )
                if status_result.scalar_one_or_none() is None:
                    session.add(TaskStatus(**status_data))
            await session.commit()
            admin_id = str(admin_user.id)

            res_mem = await session.execute(select(User).where(User.email == member_email))
            member_user = res_mem.scalar_one()
            member_id = str(member_user.id)

            test_project = Project(
                name=f"Status Test Project {uuid.uuid4().hex[:8]}",
                created_by=admin_user.id,
            )
            session.add(test_project)
            await session.commit()
            await session.refresh(test_project)
            project_id = str(test_project.id)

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

        custom_status_ids = []

        # Ensure no leftover custom statuses exist from previous runs
        async with AsyncSessionLocal() as session:
            await session.execute(
                delete(TaskStatus).where(
                    TaskStatus.slug.in_(["qa-testing", "blocked", "staging-review", "member-col"])
                )
            )
            await session.commit()

        try:
            # 1. GET /statuses: Unauthorized without token
            res_no_auth = await client.get("/task_management/api/v1/statuses")
            assert res_no_auth.status_code == 401

            # 2. GET /statuses: Authenticated member/admin retrieves default statuses
            res_get = await client.get("/task_management/api/v1/statuses", headers=member_headers)
            assert res_get.status_code == 200
            initial_statuses = res_get.json()
            assert len(initial_statuses) >= 3
            slugs = [s["slug"] for s in initial_statuses]
            assert "todo" in slugs
            assert "in-progress" in slugs
            assert "completed" in slugs

            # 3. POST /statuses: Member forbidden -> 403 ADMIN_REQUIRED
            res_mem_post = await client.post(
                "/task_management/api/v1/statuses",
                json={
                    "slug": "member-col",
                    "label": "Member Column",
                    "color": "#f59e0b",
                    "order_num": 4,
                },
                headers=member_headers,
            )
            assert res_mem_post.status_code == 403

            # 4. POST /statuses: Admin creates 4th status
            res_s4 = await client.post(
                "/task_management/api/v1/statuses",
                json={
                    "slug": "qa-testing",
                    "label": "QA Testing",
                    "color": "#f59e0b",
                    "order_num": 4,
                    "project_id": project_id,
                },
                headers=admin_headers,
            )
            assert res_s4.status_code == 201
            s4_data = res_s4.json()
            assert s4_data["slug"] == "qa-testing"
            assert s4_data["label"] == "QA Testing"
            assert s4_data["order_num"] == 4
            custom_status_ids.append(s4_data["id"])

            # 5. POST /statuses: Conflict if slug already exists -> 409 STATUS_SLUG_EXISTS
            res_dup = await client.post(
                "/task_management/api/v1/statuses",
                json={
                    "slug": "qa-testing",
                    "label": "Duplicate Testing",
                    "color": "#f59e0b",
                    "order_num": 4,
                    "project_id": project_id,
                },
                headers=admin_headers,
            )
            assert res_dup.status_code == 409, res_dup.text
            assert res_dup.json()["error_code"] == "STATUS_SLUG_EXISTS"

            # 6. POST /statuses: Admin creates 5th status (at cap)
            res_s5 = await client.post(
                "/task_management/api/v1/statuses",
                json={
                    "slug": "code-review",
                    "label": "Code Review",
                    "color": "#8b5cf6",
                    "order_num": 5,
                    "project_id": project_id,
                },
                headers=admin_headers,
            )
            assert res_s5.status_code == 201
            s5_data = res_s5.json()
            assert s5_data["slug"] == "code-review"
            custom_status_ids.append(s5_data["id"])

            # 7. PATCH /statuses/reorder persists project status order
            res_before_reorder = await client.get(
                "/task_management/api/v1/statuses",
                params={"projectId": project_id},
                headers=admin_headers,
            )
            assert res_before_reorder.status_code == 200
            reordered_slugs = [
                status["slug"] for status in reversed(res_before_reorder.json())
            ]
            res_reorder = await client.patch(
                "/task_management/api/v1/statuses/reorder",
                json={
                    "project_id": project_id,
                    "status_slugs": reordered_slugs,
                },
                headers=admin_headers,
            )
            assert res_reorder.status_code == 200, res_reorder.text
            assert [status["slug"] for status in res_reorder.json()] == reordered_slugs
            assert [status["order_num"] for status in res_reorder.json()] == list(
                range(1, len(reordered_slugs) + 1)
            )
            async with AsyncSessionLocal() as session:
                await ensure_project_statuses(session, uuid.UUID(project_id))
            res_after_backfill = await client.get(
                "/task_management/api/v1/statuses",
                params={"projectId": project_id},
                headers=admin_headers,
            )
            assert [
                status["slug"] for status in res_after_backfill.json()
            ] == reordered_slugs

            # 8. POST /statuses: Cap of 5 reached -> 400 MAX_STATUS_LIMIT_REACHED
            res_s6 = await client.post(
                "/task_management/api/v1/statuses",
                json={
                    "slug": "deploy-stage",
                    "label": "Deploy Stage",
                    "color": "#ec4899",
                    "order_num": 5,
                    "project_id": project_id,
                },
                headers=admin_headers,
            )
            assert res_s6.status_code == 400
            assert res_s6.json()["error_code"] == "MAX_STATUS_LIMIT_REACHED"

            # 9. DELETE /statuses/{id}: Member forbidden -> 403 ADMIN_REQUIRED
            res_del_mem = await client.delete(
                f"/task_management/api/v1/statuses/{s5_data['id']}",
                headers=member_headers,
            )
            assert res_del_mem.status_code == 403

            # 10. DELETE /statuses/{id}: Cannot delete default status (todo) -> 400 DEFAULT_STATUS_CANNOT_BE_DELETED
            todo_status = next(s for s in initial_statuses if s["slug"] == "todo")
            res_del_def = await client.delete(
                f"/task_management/api/v1/statuses/{todo_status['id']}",
                headers=admin_headers,
            )
            assert res_del_def.status_code == 400
            assert res_del_def.json()["error_code"] == "DEFAULT_STATUS_CANNOT_BE_DELETED"

            # 11. DELETE /statuses/{id}: Delete non-existent status -> 404 STATUS_NOT_FOUND
            fake_id = str(uuid.uuid4())
            res_del_fake = await client.delete(
                f"/task_management/api/v1/statuses/{fake_id}",
                headers=admin_headers,
            )
            assert res_del_fake.status_code == 404
            assert res_del_fake.json()["error_code"] == "STATUS_NOT_FOUND"

            # 12. DELETE /statuses/{id}: Admin deletes custom status #5 -> 200 OK
            res_del_s5 = await client.delete(
                f"/task_management/api/v1/statuses/{s5_data['id']}",
                headers=admin_headers,
            )
            assert res_del_s5.status_code == 200
            assert res_del_s5.json()["success"] is True

            # 13. Verify count is now 4, so admin can create another column again!
            res_get_after = await client.get(
                "/task_management/api/v1/statuses",
                params={"projectId": project_id},
                headers=admin_headers,
            )
            assert res_get_after.status_code == 200
            assert len(res_get_after.json()) == 4

            # 14. Admin can add new 5th column now
            res_s5_new = await client.post(
                "/task_management/api/v1/statuses",
                json={
                    "slug": "staging-review",
                    "label": "Staging Review",
                    "color": "#14b8a6",
                    "order_num": 5,
                    "project_id": project_id,
                },
                headers=admin_headers,
            )
            assert res_s5_new.status_code == 201
            custom_status_ids.append(res_s5_new.json()["id"])

        finally:
            async with AsyncSessionLocal() as session:
                for sid in custom_status_ids:
                    try:
                        s_uuid = uuid.UUID(sid)
                        await session.execute(delete(TaskStatus).where(TaskStatus.id == s_uuid))
                    except Exception:
                        pass
                await session.execute(delete(Project).where(Project.id == uuid.UUID(project_id)))
                await session.execute(
                    delete(User).where(User.email.in_([admin_email, member_email]))
                )
                await session.commit()
