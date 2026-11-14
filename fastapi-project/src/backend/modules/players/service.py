import re
from typing import Any

from bson import ObjectId
from pymongo import ASCENDING, DESCENDING
from pymongo.asynchronous.database import AsyncDatabase

from backend.core.constants import Collection, PlayerCategory
from backend.core.exceptions import ConflictError, NotFoundError
from backend.core.pagination import PageParams
from backend.core.time import utc_now
from backend.modules.players.schemas import PlayerCreate, PlayerOut, PlayerUpdate
from backend.utils.validators import HOME_COUNTRY

SORT_FIELDS = {
    "full_name": "full_name",
    "base_price": "base_price",
    "country": "country",
    "created_at": "created_at",
}


async def create_player(db: AsyncDatabase, data: PlayerCreate) -> dict[str, Any]:
    now = utc_now()
    doc = {**data.to_document(), "created_at": now, "updated_at": now}
    result = await db[Collection.PLAYERS].insert_one(doc)
    doc["_id"] = result.inserted_id
    return doc


async def list_players(
    db: AsyncDatabase,
    page: PageParams,
    *,
    q: str | None,
    category: PlayerCategory | None,
    country: str | None,
    overseas: bool | None,
    is_active: bool | None,
    sort: str,
    order: str,
) -> tuple[list[dict[str, Any]], int]:
    query: dict[str, Any] = {}
    if q:
        pattern = re.escape(q.strip())
        query["$or"] = [
            {"full_name": {"$regex": pattern, "$options": "i"}},
            {"short_name": {"$regex": pattern, "$options": "i"}},
        ]
    if category:
        query["category"] = str(category)
    if country:
        query["country"] = country
    elif overseas is not None:
        query["country"] = {"$ne": HOME_COUNTRY} if overseas else HOME_COUNTRY
    if is_active is not None:
        query["is_active"] = is_active

    direction = ASCENDING if order == "asc" else DESCENDING
    cursor = (
        db[Collection.PLAYERS]
        .find(query)
        .sort([(SORT_FIELDS.get(sort, "full_name"), direction), ("_id", ASCENDING)])
        .skip(page.skip)
        .limit(page.page_size)
    )
    items = await cursor.to_list()
    total = await db[Collection.PLAYERS].count_documents(query)
    return items, total


async def get_player(db: AsyncDatabase, player_id: ObjectId) -> dict[str, Any]:
    player = await db[Collection.PLAYERS].find_one({"_id": player_id})
    if not player:
        raise NotFoundError("Player not found")
    return player


async def update_player(
    db: AsyncDatabase, player_id: ObjectId, data: PlayerUpdate
) -> dict[str, Any]:
    existing = PlayerOut.model_validate(await get_player(db, player_id))
    merged = existing.model_dump(
        exclude={"id", "is_overseas", "created_at", "updated_at"}
    )
    merged.update(data.model_dump(exclude_unset=True))
    validated = PlayerCreate.model_validate(merged)

    changes = {**validated.to_document(), "updated_at": utc_now()}
    player = await db[Collection.PLAYERS].find_one_and_update(
        {"_id": player_id}, {"$set": changes}, return_document=True
    )
    if not player:
        raise NotFoundError("Player not found")
    return player


async def delete_player(db: AsyncDatabase, player_id: ObjectId) -> None:
    await get_player(db, player_id)
    if await db[Collection.ROOM_PLAYERS].find_one({"player_id": player_id}):
        raise ConflictError(
            "This player is part of an auction room. "
            "Deactivate them instead of deleting."
        )
    await db[Collection.PLAYERS].delete_one({"_id": player_id})
