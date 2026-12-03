import uuid
import asyncio
from datetime import datetime, timezone, timedelta
import pytest
from httpx import AsyncClient, ASGITransport
from app.main import app
from app.core.database import AsyncSessionLocal
from app.models.user import User

@pytest.mark.asyncio
async def test_auth_full_cycle():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        unique_email = f"qa.user.{uuid.uuid4().hex[:8]}@workstream.io"
        
        # 1. Register
        reg_payload = {
            "name": "QA Test User",
            "email": unique_email,
            "password": "Password123!",
        }
        res_reg = await client.post("/task_management/api/v1/auth/register", json=reg_payload)
        assert res_reg.status_code == 201
        assert "id" not in res_reg.json()

        # 2. Login (stores exactly two keys: userid:{user_id} and refresh_token:{user_id} in Redis)
        login_payload = {
            "email": unique_email,
            "password": "Password123!",
        }
        res_login = await client.post("/task_management/api/v1/auth/login", json=login_payload)
        assert res_login.status_code == 200
        tokens = res_login.json()
        access_token = tokens["access_token"]
        refresh_token = tokens["refresh_token"]
        assert tokens["access_token_expires_in"] == 3600

        # 3. Test /me with standard "Bearer <token>"
        headers_bearer = {"Authorization": f"Bearer {access_token}"}
        res_me = await client.get("/task_management/api/v1/auth/me", headers=headers_bearer)
        assert res_me.status_code == 200
        assert res_me.json()["email"] == unique_email
        logged_in_uid = res_me.json()["id"]

        # Verify Redis keys: userid:{id} value is user_id, and refresh_token:{id}
        from app.core.redis import redis_client
        assert await redis_client.get(f"userid:{logged_in_uid}") == logged_in_uid
        assert await redis_client.get(f"refresh_token:{logged_in_uid}") == refresh_token

        # 3b. Test /me with raw token directly (without "Bearer ")
        headers_raw = {"Authorization": access_token}
        res_me_raw = await client.get("/task_management/api/v1/auth/me", headers=headers_raw)
        assert res_me_raw.status_code == 200
        assert res_me_raw.json()["email"] == unique_email

        # 3c. Test /me rejecting refresh_token if sent as bearer token
        headers_refresh = {"Authorization": f"Bearer {refresh_token}"}
        res_me_reject_refresh = await client.get("/task_management/api/v1/auth/me", headers=headers_refresh)
        assert res_me_reject_refresh.status_code == 401
        assert res_me_reject_refresh.json()["error_code"] == "INVALID_TOKEN"

        # 4. Refresh token rotation (stores new refresh token in Redis, invalidates old)
        res_refresh = await client.post("/task_management/api/v1/auth/refresh", json={"refresh_token": refresh_token})
        assert res_refresh.status_code == 200
        new_refresh_token = res_refresh.json()["refresh_token"]

        # 5. Logout via Authorization header (no request body)
        res_logout = await client.post("/task_management/api/v1/auth/logout", headers=headers_bearer)
        assert res_logout.status_code == 200

        # 6. Verify refresh token is removed from Redis: refreshing after logout fails with 401
        res_blocked_refresh = await client.post("/task_management/api/v1/auth/refresh", json={"refresh_token": new_refresh_token})
        assert res_blocked_refresh.status_code == 401
        assert res_blocked_refresh.json()["error_code"] == "INVALID_REFRESH_TOKEN"

        # 7. Verify user session key is removed from Redis: /me fails with 401 (system decided to walk out)
        res_blocked_me = await client.get("/task_management/api/v1/auth/me", headers=headers_bearer)
        assert res_blocked_me.status_code == 401
        assert res_blocked_me.json()["error_code"] == "INVALID_TOKEN"

        # 8. Test logging in again and logging out via Authorization header (no body)
        res_login2 = await client.post("/task_management/api/v1/auth/login", json=login_payload)
        assert res_login2.status_code == 200
        token2 = res_login2.json()["access_token"]
        headers2 = {"Authorization": f"Bearer {token2}"}

        res_me2 = await client.get("/task_management/api/v1/auth/me", headers=headers2)
        assert res_me2.status_code == 200
        user_id_val = res_me2.json()["id"]

        # Confirm userid and refresh_token in Redis
        assert await redis_client.get(f"userid:{user_id_val}") == user_id_val
        assert await redis_client.get(f"refresh_token:{user_id_val}") is not None

        # Logout via Authorization header
        res_logout2 = await client.post("/task_management/api/v1/auth/logout", headers=headers2)
        assert res_logout2.status_code == 200

        # Confirm userid and refresh_token removed from Redis
        assert await redis_client.get(f"userid:{user_id_val}") is None
        assert await redis_client.get(f"refresh_token:{user_id_val}") is None

        # Verify system walked out user (rejected with 401 because userid:{user_id} was deleted)
        res_me_walkout = await client.get("/task_management/api/v1/auth/me", headers=headers2)
        assert res_me_walkout.status_code == 401
        assert res_me_walkout.json()["error_code"] == "INVALID_TOKEN"


@pytest.mark.asyncio
async def test_invitation_flow_and_htmx():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        test_email = f"invited.{uuid.uuid4().hex[:8]}@workstream.io"
        invite_tok = uuid.uuid4().hex

        # Create a pending invited user in DB
        async with AsyncSessionLocal() as session:
            pending_user = User(
                id=uuid.uuid4(),
                email=test_email,
                name="Invited Member",
                hashed_password=None,
                role="member",
                status="pending",
                invite_token=invite_tok,
                invite_expires_at=datetime.now(timezone.utc) + timedelta(hours=48),
            )
            session.add(pending_user)
            await session.commit()

        # 1. Validate invite via JSON API (GET /invites/validate)
        res_validate = await client.get(f"/task_management/api/v1/auth/invites/validate?token={invite_tok}")
        assert res_validate.status_code == 200
        assert res_validate.json()["valid"] is True
        assert res_validate.json()["user"]["email"] == test_email

        # 2. View HTMX invite card (GET /invites/view)
        res_htmx = await client.get(f"/task_management/api/v1/auth/invites/view?token={invite_tok}")
        assert res_htmx.status_code == 200
        assert "text/html" in res_htmx.headers["content-type"]
        assert "hx-post" in res_htmx.text
        assert test_email in res_htmx.text

        # 3. Accept invite and set password (POST /invites/accept)
        accept_payload = {
            "token": invite_tok,
            "password": "ActivatedPass123!",
        }
        res_accept = await client.post("/task_management/api/v1/auth/invites/accept", json=accept_payload)
        assert res_accept.status_code == 200
        assert res_accept.json()["success"] is True

        # 4. Verify login with the activated account works
        res_login = await client.post("/task_management/api/v1/auth/login", json={
            "email": test_email,
            "password": "ActivatedPass123!",
        })
        assert res_login.status_code == 200
        assert "access_token" in res_login.json()

    @pytest.mark.asyncio
    async def test_invite_dispatch_and_resend_flow(self, client: AsyncClient):
        # 1. Login as super admin
        login_res = await client.post("/task_management/api/v1/auth/login", json={
            "email": "monish@gmail.com",
            "password": "monish@123",
        })
        assert login_res.status_code == 200
        admin_token = login_res.json()["access_token"]
        auth_header = {"Authorization": f"Bearer {admin_token}"}

        # 2. Admin invites a new user with only name and email
        new_email = f"sarah_invite_{uuid.uuid4().hex[:6]}@workstream.io"
        invite_res = await client.post(
            "/task_management/api/v1/users/invite",
            headers=auth_header,
            json={
                "name": "Sarah Connor",
                "email": new_email,
            },
        )
        assert invite_res.status_code == 201
        data = invite_res.json()
        assert data["email"] == new_email
        assert data["status"] == "pending"
        assert "id" in data

        # 3. Test duplicate invite raises USER_ALREADY_ACTIVE or 400
        dup_res = await client.post(
            "/task_management/api/v1/users/invite",
            headers=auth_header,
            json={
                "name": "Sarah Connor",
                "email": new_email,
                "role": "member",
            },
        )
        assert dup_res.status_code == 400

        # 4. Admin resends invite
        resend_res = await client.post(
            "/task_management/api/v1/users/resend-invite",
            headers=auth_header,
            json={"email": new_email},
        )
        assert resend_res.status_code == 200
        assert resend_res.json()["success"] is True

        # 5. Non-admin trying to invite is rejected with 403
        member_login = await client.post("/task_management/api/v1/auth/register", json={
            "name": "Regular Member",
            "email": f"reg_{uuid.uuid4().hex[:6]}@workstream.io",
            "password": "MemberPass123!",
        })
        assert member_login.status_code == 201
        m_login = await client.post("/task_management/api/v1/auth/login", json={
            "email": member_login.json()["email"],
            "password": "MemberPass123!",
        })
        member_token = m_login.json()["access_token"]

        forbidden_res = await client.post(
            "/task_management/api/v1/users/invite",
            headers={"Authorization": f"Bearer {member_token}"},
            json={
                "name": "Another User",
                "email": "another@workstream.io",
                "role": "member",
            },
        )
        assert forbidden_res.status_code == 403
        assert forbidden_res.json()["error_code"] == "ADMIN_REQUIRED"

        # Teardown: Clean up temporary test users so DB remains clean
        async with AsyncSessionLocal() as session:
            from sqlalchemy import delete
            await session.execute(
                delete(User).where(User.email.like("%@workstream.io"))
            )
            await session.commit()
