from typing import Annotated, Any

from fastapi import Depends, Request
from pymongo.asynchronous.database import AsyncDatabase

from backend.core.database import get_db
from backend.core.exceptions import UnauthorizedError
from backend.modules.auth.service import get_user_from_token

Db = Annotated[AsyncDatabase, Depends(get_db)]


def extract_bearer_token(request: Request) -> str | None:
    header = request.headers.get("Authorization", "")
    scheme, _, token = header.partition(" ")
    if scheme.lower() != "bearer" or not token:
        return None
    return token


async def get_current_admin(request: Request, db: Db) -> dict[str, Any]:
    token = extract_bearer_token(request)
    if not token:
        raise UnauthorizedError("Authentication required")
    return await get_user_from_token(db, token, "access")


CurrentAdmin = Annotated[dict[str, Any], Depends(get_current_admin)]
