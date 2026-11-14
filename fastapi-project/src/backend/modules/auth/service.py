from datetime import datetime
from typing import Any

from bson import ObjectId
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from backend.core.constants import Collection, UserRole
from backend.core.exceptions import ConflictError, UnauthorizedError
from backend.core.rate_limit import FailureRateLimiter
from backend.core.security import (
    TokenType,
    create_token,
    decode_token,
    hash_password,
    verify_password,
)
from backend.core.time import utc_now

_login_limiter = FailureRateLimiter(
    10, 300, "Too many failed login attempts. Try again later."
)


async def authenticate(
    db: AsyncDatabase, username: str, password: str, client_ip: str
) -> dict[str, Any]:
    key = f"{client_ip}:{username.lower()}"
    _login_limiter.check(key)

    user = await db[Collection.USERS].find_one({"username": username.lower()})
    if not user or not verify_password(user["password_hash"], password):
        _login_limiter.record_failure(key)
        raise UnauthorizedError("Invalid username or password")
    if not user["is_active"]:
        raise UnauthorizedError("This account is disabled")

    _login_limiter.reset(key)
    now = utc_now()
    await db[Collection.USERS].update_one(
        {"_id": user["_id"]}, {"$set": {"last_login_at": now}}
    )
    user["last_login_at"] = now
    return user


def issue_tokens(user: dict[str, Any]) -> tuple[str, datetime, str, datetime]:
    version = user.get("token_version", 0)
    access, access_exp = create_token(str(user["_id"]), "access", version)
    refresh, refresh_exp = create_token(str(user["_id"]), "refresh", version)
    return access, access_exp, refresh, refresh_exp


async def get_user_from_token(
    db: AsyncDatabase, token: str, token_type: TokenType
) -> dict[str, Any]:
    payload = decode_token(token, token_type)
    try:
        user_id = ObjectId(payload["sub"])
    except Exception as exc:
        raise UnauthorizedError("Invalid token") from exc

    user = await db[Collection.USERS].find_one({"_id": user_id})
    if (
        not user
        or not user["is_active"]
        or user.get("token_version", 0) != payload.get("ver")
    ):
        raise UnauthorizedError("Session is no longer valid")
    return user


async def revoke_sessions(db: AsyncDatabase, user_id: ObjectId) -> None:
    await db[Collection.USERS].update_one(
        {"_id": user_id},
        {"$inc": {"token_version": 1}, "$set": {"updated_at": utc_now()}},
    )


async def create_admin(db: AsyncDatabase, username: str, password: str) -> ObjectId:
    now = utc_now()
    try:
        result = await db[Collection.USERS].insert_one(
            {
                "username": username.lower(),
                "password_hash": hash_password(password),
                "role": UserRole.ADMIN,
                "is_active": True,
                "token_version": 0,
                "created_at": now,
                "updated_at": now,
                "last_login_at": None,
            }
        )
    except DuplicateKeyError as exc:
        raise ConflictError(f"User '{username}' already exists") from exc
    return result.inserted_id
