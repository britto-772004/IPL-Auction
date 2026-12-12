from fastapi import APIRouter, BackgroundTasks, Request, Response, status

from backend.core.config import settings
from backend.core.constants import API_PREFIX
from backend.core.exceptions import UnauthorizedError
from backend.modules.auth import service
from backend.modules.auth.dependencies import CurrentAdmin, Db
from backend.modules.auth.emails import send_password_reset_email
from backend.modules.auth.schemas import (
    ForgotPasswordRequest,
    LoginRequest,
    MessageResponse,
    ResetPasswordRequest,
    TokenResponse,
    UserOut,
)

router = APIRouter(prefix="/auth", tags=["Auth"])

REFRESH_COOKIE = "refresh_token"
REFRESH_COOKIE_PATH = f"{API_PREFIX}/auth"


def _set_refresh_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        REFRESH_COOKIE,
        token,
        max_age=settings.jwt_refresh_ttl_days * 24 * 3600,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="strict",
        path=REFRESH_COOKIE_PATH,
    )


@router.post("/login", response_model=TokenResponse)
async def login(
    body: LoginRequest, request: Request, response: Response, db: Db
) -> TokenResponse:
    client_ip = request.client.host if request.client else "unknown"
    user = await service.authenticate(db, body.username, body.password, client_ip)
    access, access_exp, refresh, _ = service.issue_tokens(user)
    _set_refresh_cookie(response, refresh)
    return TokenResponse(access_token=access, expires_at=access_exp)


@router.post(
    "/forgot-password",
    response_model=MessageResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
async def forgot_password(
    body: ForgotPasswordRequest,
    request: Request,
    background: BackgroundTasks,
    db: Db,
) -> MessageResponse:
    client_ip = request.client.host if request.client else "unknown"

    async def send(email: str, token: str) -> bool:
        # Mail goes out after the response so timing doesn't reveal whether the
        # address belongs to an admin.
        background.add_task(send_password_reset_email, email, token)
        return True

    await service.request_password_reset(db, body.email, client_ip, send)
    return MessageResponse(
        message="If that email belongs to an admin, a reset link is on its way."
    )


@router.post("/reset-password", response_model=TokenResponse)
async def reset_password(
    body: ResetPasswordRequest, request: Request, response: Response, db: Db
) -> TokenResponse:
    client_ip = request.client.host if request.client else "unknown"
    user = await service.reset_password(db, body.token, body.password, client_ip)
    access, access_exp, refresh, _ = service.issue_tokens(user)
    _set_refresh_cookie(response, refresh)
    return TokenResponse(access_token=access, expires_at=access_exp)


@router.post("/refresh", response_model=TokenResponse)
async def refresh(request: Request, response: Response, db: Db) -> TokenResponse:
    token = request.cookies.get(REFRESH_COOKIE)
    if not token:
        raise UnauthorizedError("No refresh session")
    user = await service.get_user_from_token(db, token, "refresh")
    access, access_exp, new_refresh, _ = service.issue_tokens(user)
    _set_refresh_cookie(response, new_refresh)
    return TokenResponse(access_token=access, expires_at=access_exp)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(admin: CurrentAdmin, response: Response, db: Db) -> Response:
    await service.revoke_sessions(db, admin["_id"])
    response.status_code = status.HTTP_204_NO_CONTENT
    response.delete_cookie(REFRESH_COOKIE, path=REFRESH_COOKIE_PATH)
    return response


@router.get("/me", response_model=UserOut)
async def me(admin: CurrentAdmin) -> UserOut:
    return UserOut.model_validate(admin)
