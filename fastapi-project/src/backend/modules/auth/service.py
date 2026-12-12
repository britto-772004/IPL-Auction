import hashlib
import secrets
from collections.abc import Awaitable, Callable
from datetime import datetime, timedelta
from typing import Any

from bson import ObjectId
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from backend.core.config import settings
from backend.core.constants import Collection, UserRole
from backend.core.exceptions import AppError, ConflictError, UnauthorizedError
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


_forgot_limiter = FailureRateLimiter(
    5, 900, "Too many reset requests. Try again in a few minutes."
)
_reset_limiter = FailureRateLimiter(
    10, 900, "Too many attempts. Request a new reset link later."
)
MAX_RESETS_PER_WINDOW = 3
RESET_WINDOW = timedelta(minutes=15)

INVALID_RESET = "This reset link is invalid or has expired. Request a new one."


def normalize_email(email: str) -> str:
    return email.strip().lower()


def _hash_reset_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


async def authenticate(
    db: AsyncDatabase, username: str, password: str, client_ip: str
) -> dict[str, Any]:
    key = f"{client_ip}:{username.lower()}"
    _login_limiter.check(key)

    user = await db[Collection.USERS].find_one({"username": username.strip().lower()})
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


async def upsert_admin(
    db: AsyncDatabase, email: str, password: str
) -> tuple[ObjectId, bool]:
    """Create the admin for ``email`` or reset its password. Returns (id, created).

    The email doubles as the username, so the admin signs in with it.
    """
    email = normalize_email(email)
    now = utc_now()
    existing = await db[Collection.USERS].find_one(
        {"$or": [{"email": email}, {"username": email}]}
    )
    if existing:
        await db[Collection.USERS].update_one(
            {"_id": existing["_id"]},
            {
                "$set": {
                    "email": email,
                    "password_hash": hash_password(password),
                    "role": UserRole.ADMIN,
                    "is_active": True,
                    "updated_at": now,
                },
                "$inc": {"token_version": 1},
            },
        )
        return existing["_id"], False

    result = await db[Collection.USERS].insert_one(
        {
            "username": email,
            "email": email,
            "password_hash": hash_password(password),
            "role": UserRole.ADMIN,
            "is_active": True,
            "token_version": 0,
            "created_at": now,
            "updated_at": now,
            "last_login_at": None,
        }
    )
    return result.inserted_id, True


async def request_password_reset(
    db: AsyncDatabase,
    email: str,
    client_ip: str,
    send: Callable[[str, str], Awaitable[bool]],
) -> None:
    """Email a single-use reset link to the admin with this address.

    Always looks the same to the caller, whether or not the address exists, so
    it cannot be used to discover which emails are admins.
    """
    _forgot_limiter.check(client_ip)
    _forgot_limiter.record_failure(client_ip)

    email = normalize_email(email)
    user = await db[Collection.USERS].find_one({"email": email})
    if not user or not user["is_active"]:
        return

    now = utc_now()
    recent = await db[Collection.PASSWORD_RESETS].count_documents(
        {"user_id": user["_id"], "created_at": {"$gt": now - RESET_WINDOW}}
    )
    if recent >= MAX_RESETS_PER_WINDOW:
        return

    token = secrets.token_urlsafe(32)
    await db[Collection.PASSWORD_RESETS].insert_one(
        {
            "user_id": user["_id"],
            "token_hash": _hash_reset_token(token),
            "created_at": now,
            "expires_at": now + timedelta(minutes=settings.password_reset_ttl_minutes),
            "used_at": None,
        }
    )
    await send(user["email"], token)


async def reset_password(
    db: AsyncDatabase, token: str, new_password: str, client_ip: str
) -> dict[str, Any]:
    _reset_limiter.check(client_ip)
    now = utc_now()
    claimed = await db[Collection.PASSWORD_RESETS].find_one_and_update(
        {
            "token_hash": _hash_reset_token(token),
            "used_at": None,
            "expires_at": {"$gt": now},
        },
        {"$set": {"used_at": now}},
    )
    if not claimed:
        _reset_limiter.record_failure(client_ip)
        raise AppError(INVALID_RESET)

    user = await db[Collection.USERS].find_one_and_update(
        {"_id": claimed["user_id"], "is_active": True},
        {
            "$set": {
                "password_hash": hash_password(new_password),
                "updated_at": now,
                "last_login_at": now,
            },
            # Signs out every existing session, including a thief's.
            "$inc": {"token_version": 1},
        },
        return_document=True,
    )
    if not user:
        raise AppError(INVALID_RESET)

    await db[Collection.PASSWORD_RESETS].delete_many({"user_id": user["_id"]})
    _reset_limiter.reset(client_ip)
    _login_limiter.reset(f"{client_ip}:{user['username']}")
    return user
