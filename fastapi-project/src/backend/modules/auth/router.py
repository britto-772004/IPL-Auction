from fastapi import APIRouter, Request, Response, status

from backend.core.config import settings
from backend.core.constants import API_PREFIX
from backend.core.exceptions import UnauthorizedError
from backend.modules.auth import service
from backend.modules.auth.dependencies import CurrentAdmin, Db
from backend.modules.auth.schemas import LoginRequest, TokenResponse, UserOut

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
