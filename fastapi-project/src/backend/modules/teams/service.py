import re
from typing import Any

from bson import ObjectId
from pymongo import ASCENDING, DESCENDING
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from backend.core.constants import Collection
from backend.core.exceptions import ConflictError, NotFoundError
from backend.core.pagination import PageParams
from backend.core.time import utc_now
from backend.modules.teams.schemas import TeamCreate, TeamUpdate

SORT_FIELDS = {"name": "name", "short_name": "short_name", "created_at": "created_at"}


def _duplicate_error(exc: DuplicateKeyError) -> ConflictError:
    field = "short name" if "short_name" in str(exc) else "name"
    return ConflictError(f"A team with this {field} already exists")


async def create_team(db: AsyncDatabase, data: TeamCreate) -> dict[str, Any]:
    now = utc_now()
    doc = {**data.model_dump(), "created_at": now, "updated_at": now}
    try:
        result = await db[Collection.TEAMS].insert_one(doc)
    except DuplicateKeyError as exc:
        raise _duplicate_error(exc) from exc
    doc["_id"] = result.inserted_id
    return doc


async def list_teams(
    db: AsyncDatabase,
    page: PageParams,
    q: str | None,
    is_active: bool | None,
    sort: str,
    order: str,
) -> tuple[list[dict[str, Any]], int]:
    query: dict[str, Any] = {}
    if q:
        pattern = re.escape(q.strip())
        query["$or"] = [
            {"name": {"$regex": pattern, "$options": "i"}},
            {"short_name": {"$regex": pattern, "$options": "i"}},
        ]
    if is_active is not None:
        query["is_active"] = is_active

    direction = ASCENDING if order == "asc" else DESCENDING
    cursor = (
        db[Collection.TEAMS]
        .find(query)
        .sort(SORT_FIELDS.get(sort, "name"), direction)
        .skip(page.skip)
        .limit(page.page_size)
    )
    items = await cursor.to_list()
    total = await db[Collection.TEAMS].count_documents(query)
    return items, total


async def get_team(db: AsyncDatabase, team_id: ObjectId) -> dict[str, Any]:
    team = await db[Collection.TEAMS].find_one({"_id": team_id})
    if not team:
        raise NotFoundError("Team not found")
    return team


async def update_team(
    db: AsyncDatabase, team_id: ObjectId, data: TeamUpdate
) -> dict[str, Any]:
    changes = {
        key: value
        for key, value in data.model_dump(exclude_unset=True).items()
        if value is not None or key == "logo_url"
    }
    if not changes:
        return await get_team(db, team_id)
    changes["updated_at"] = utc_now()
    try:
        team = await db[Collection.TEAMS].find_one_and_update(
            {"_id": team_id}, {"$set": changes}, return_document=True
        )
    except DuplicateKeyError as exc:
        raise _duplicate_error(exc) from exc
    if not team:
        raise NotFoundError("Team not found")
    return team


async def delete_team(db: AsyncDatabase, team_id: ObjectId) -> None:
    await get_team(db, team_id)
    if await db[Collection.ROOM_TEAMS].find_one({"team_id": team_id}):
        raise ConflictError(
            "This team is part of an auction room. Deactivate it instead of deleting."
        )
    await db[Collection.TEAMS].delete_one({"_id": team_id})
