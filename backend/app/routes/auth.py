import os
from typing import Optional
from fastapi import APIRouter, Depends, Query, Request, status, Body, Header, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.security import OAuth2PasswordRequestForm
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.templating import Jinja2Templates
from pydantic import ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.config import settings
from app.core.deps import get_current_user, require_role
from app.models.user import User
from app.handlers.auth_handler import auth_handler
from app.schemas.auth import (
    UserLoginRequest,
    RefreshTokenRequest,
    UserLogoutRequest,
    UserRegisterRequest,
    TokenResponse,
    MessageResponse,
    UserRegisterResponse,
    InviteAcceptRequest,
    InviteValidateResponse,
    InviteAcceptResponse,
)
from app.schemas.user import UserResponse
from app.exceptions import (
    AppException,
    InvalidInviteTokenException,
    InviteExpiredException,
    UserAlreadyActiveException,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])

# Jinja2 template setup for HTMX invitation card
templates_dir = os.path.join(os.path.dirname(__file__), "..", "templates")
templates = Jinja2Templates(directory=templates_dir)


@router.post(
    "/login",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
    summary="Authenticate user and return dual tokens",
)
async def login(
    payload: UserLoginRequest,
    db: AsyncSession = Depends(get_db),
):
    return await auth_handler.login(payload, db)


@router.post(
    "/login/oauth",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
    summary="OAuth2-compatible login for Swagger UI",
    include_in_schema=False,
)
async def oauth_login(
    form: OAuth2PasswordRequestForm = Depends(),
    db: AsyncSession = Depends(get_db),
):
    payload = UserLoginRequest(email=form.username, password=form.password)
    return await auth_handler.login(payload, db)


@router.post(
    "/refresh",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
    summary="Rotate refresh token and issue new access token",
)
async def refresh(
    payload: RefreshTokenRequest,
    db: AsyncSession = Depends(get_db),
):
    return await auth_handler.refresh(payload, db)


@router.post(
    "/logout",
    response_model=MessageResponse,
    status_code=status.HTTP_200_OK,
    summary="Revoke session and remove refresh token",
)
async def logout(
    current_user: User = Depends(get_current_user),
):
    return await auth_handler.logout(current_user.id)


@router.post(
    "/register",
    response_model=UserRegisterResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Self-register a new member account",
)
async def register(
    payload: UserRegisterRequest,
    db: AsyncSession = Depends(get_db),
):
    return await auth_handler.register(payload, db)


@router.get(
    "/me",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Get current authenticated user profile",
)
async def get_me(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await auth_handler.get_me(db, current_user.id)


# ─────────────────────────────────────────────────────────────────────────────
# Invitation Endpoints 
# ─────────────────────────────────────────────────────────────────────────────

@router.get(
    "/invites/view",
    response_class=HTMLResponse,
    summary="Server-rendered HTMX invitation card",
)
async def view_invite_html(
    request: Request,
    token: str = Query(...),
    db: AsyncSession = Depends(get_db),
):
    try:
        validation = await auth_handler.validate_invite(db, token=token)
        user_email = validation.user.get("email") if validation.user else ""
        return templates.TemplateResponse(
            request=request,
            name="invite.html",
            context={
                "token": token,
                "user_email": user_email,
                "inviter_name": "Admin",
                "frontend_url": settings.APP_URL.rstrip("/"),
            },
        )
    except InvalidInviteTokenException:
        return templates.TemplateResponse(
            request=request,
            name="invite_error.html",
            context={
                "frontend_url": settings.APP_URL.rstrip("/"),
                "title": "Invalid Invitation Link",
                "message": "This invitation link is invalid or does not exist.",
                "detail": "Ask your workspace administrator to send you a new invitation.",
            },
            status_code=404,
        )
    except InviteExpiredException:
        return templates.TemplateResponse(
            request=request,
            name="invite_error.html",
            context={
                "frontend_url": settings.APP_URL.rstrip("/"),
                "title": "Invitation Has Expired",
                "message": "This invitation link is no longer valid because it has expired.",
                "detail": "Invitation links remain valid for 48 hours. Ask an administrator to resend your invitation.",
            },
            status_code=410,
        )
    except UserAlreadyActiveException:
        return templates.TemplateResponse(
            request=request,
            name="invite_error.html",
            context={
                "frontend_url": settings.APP_URL.rstrip("/"),
                "title": "Account Already Activated",
                "message": "This account has already been activated.",
                "detail": "Continue to the login page to sign in with your password.",
                "login_link": f"{settings.APP_URL.rstrip('/')}/auth/login",
            },
            status_code=400,
        )


@router.post(
    "/invites/accept",
    response_model=InviteAcceptResponse,
    status_code=status.HTTP_200_OK,
    summary="Accept invitation & set user password",
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {
                "application/json": {
                    "schema": InviteAcceptRequest.model_json_schema(),
                }
            },
        }
    },
)
async def accept_invite(
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    content_type = request.headers.get("content-type", "")
    try:
        if "application/json" in content_type:
            try:
                raw_body = await request.json()
            except ValueError as json_err:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Invalid or empty JSON request body.",
                ) from json_err
            payload = InviteAcceptRequest.model_validate(raw_body)
        else:
            form = await request.form()
            payload = InviteAcceptRequest.model_validate({
                "email": form.get("email") or None,
                "token": form.get("token") or None,
                "password": form.get("password"),
            })
        result = await auth_handler.accept_invite(db, payload)
    except ValidationError as exc:
        if request.headers.get("hx-request") == "true":
            return HTMLResponse(
                '<div class="status error">Unable to accept this invitation.</div>',
                status_code=400,
            )
        raise RequestValidationError(exc.errors()) from exc
    except AppException as exc:
        if request.headers.get("hx-request") == "true":
            return HTMLResponse(
                '<div class="status error">Unable to accept this invitation.</div>',
                status_code=getattr(exc, "status_code", 400),
            )
        raise

    if request.headers.get("hx-request") == "true":
        redirect_email = (result.user or {}).get("email", "")
        return JSONResponse(
            content=result.model_dump(mode="json"),
            headers={
                "HX-Redirect": (
                    f"{settings.APP_URL.rstrip('/')}/auth/login"
                    "?activated=true&email="
                    f"{redirect_email}"
                )
            },
        )
    return result


@router.get(
    "/invites/validate",
    response_model=InviteValidateResponse,
    status_code=status.HTTP_200_OK,
    include_in_schema=False,
)
@router.get(
    "/accept-invite",
    response_model=InviteValidateResponse,
    status_code=status.HTTP_200_OK,
    include_in_schema=False,
)
async def validate_invite(
    token: Optional[str] = Query(None),
    email: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
):
    return await auth_handler.validate_invite(db, token=token, email=email)
