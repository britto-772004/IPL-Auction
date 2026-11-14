from typing import Any

from bson import ObjectId
from pymongo import ASCENDING, DESCENDING
from pymongo.asynchronous.client_session import AsyncClientSession
from pymongo.asynchronous.database import AsyncDatabase

from backend.core.constants import Collection, RoomPlayerStatus
from backend.core.exceptions import NotFoundError
from backend.modules.auction.schemas import (
    BidOut,
    LeaderboardEntry,
    PlayerStatusCounts,
)


async def get_room(
    db: AsyncDatabase, room_id: ObjectId, session: AsyncClientSession | None = None
) -> dict[str, Any]:
    room = await db[Collection.AUCTION_ROOMS].find_one(
        {"_id": room_id}, session=session
    )
    if not room:
        raise NotFoundError("Auction room not found")
    return room


async def player_status_counts(
    db: AsyncDatabase, room_id: ObjectId
) -> PlayerStatusCounts:
    counts = PlayerStatusCounts()
    pipeline = [
        {"$match": {"room_id": room_id}},
        {"$group": {"_id": "$status", "count": {"$sum": 1}}},
    ]
    async for row in await db[Collection.ROOM_PLAYERS].aggregate(pipeline):
        setattr(counts, row["_id"], row["count"])
        counts.total += row["count"]
    return counts


async def list_room_players(
    db: AsyncDatabase,
    room_id: ObjectId,
    statuses: list[RoomPlayerStatus] | None = None,
    sort: list[tuple[str, int]] | None = None,
) -> list[dict[str, Any]]:
    query: dict[str, Any] = {"room_id": room_id}
    if statuses:
        query["status"] = {"$in": [str(status) for status in statuses]}
    return await (
        db[Collection.ROOM_PLAYERS]
        .find(query)
        .sort(sort or [("auction_order", ASCENDING)])
        .to_list()
    )


async def min_pending_base_price(
    db: AsyncDatabase, room_id: ObjectId, session: AsyncClientSession | None = None
) -> int | None:
    player = await db[Collection.ROOM_PLAYERS].find_one(
        {"room_id": room_id, "status": RoomPlayerStatus.PENDING.value},
        {"player_snapshot.base_price": 1},
        sort=[("player_snapshot.base_price", ASCENDING)],
        session=session,
    )
    return player["player_snapshot"]["base_price"] if player else None


async def bids_for_player(
    db: AsyncDatabase, room_id: ObjectId, room_player_id: ObjectId, limit: int = 30
) -> list[BidOut]:
    bids = await (
        db[Collection.BIDS]
        .find({"room_id": room_id, "room_player_id": room_player_id})
        .sort("bid_sequence", DESCENDING)
        .limit(limit)
        .to_list()
    )
    return [BidOut.model_validate(bid) for bid in bids]


async def list_bids(
    db: AsyncDatabase,
    room_id: ObjectId,
    skip: int,
    limit: int,
    room_player_id: ObjectId | None = None,
    team_id: ObjectId | None = None,
) -> tuple[list[BidOut], int]:
    query: dict[str, Any] = {"room_id": room_id}
    if room_player_id:
        query["room_player_id"] = room_player_id
    if team_id:
        query["team_id"] = team_id
    bids = await (
        db[Collection.BIDS]
        .find(query)
        .sort([("created_at", DESCENDING), ("bid_sequence", DESCENDING)])
        .skip(skip)
        .limit(limit)
        .to_list()
    )
    total = await db[Collection.BIDS].count_documents(query)
    return [BidOut.model_validate(bid) for bid in bids], total


async def leaderboard(
    db: AsyncDatabase, room_id: ObjectId, limit: int | None = None
) -> list[LeaderboardEntry]:
    cursor = (
        db[Collection.ROOM_PLAYERS]
        .find({"room_id": room_id, "status": RoomPlayerStatus.SOLD.value})
        .sort([("sale.sold_price", DESCENDING), ("sale.sold_at", ASCENDING)])
    )
    if limit:
        cursor = cursor.limit(limit)
    sold = await cursor.to_list()
    team_ids = list({player["sale"]["team_id"] for player in sold})
    teams = {
        team["_id"]: team
        async for team in db[Collection.TEAMS].find({"_id": {"$in": team_ids}})
    }
    entries = []
    for rank, player in enumerate(sold, start=1):
        snapshot = player["player_snapshot"]
        team = teams.get(player["sale"]["team_id"], {})
        entries.append(
            LeaderboardEntry(
                rank=rank,
                room_player_id=str(player["_id"]),
                player_name=snapshot["full_name"],
                category=snapshot["category"],
                country=snapshot["country"],
                is_overseas=snapshot["is_overseas"],
                profile_image=snapshot.get("profile_image"),
                team_id=str(player["sale"]["team_id"]),
                team_name=team.get("name", "Unknown team"),
                team_short_name=team.get("short_name", "?"),
                sold_price=player["sale"]["sold_price"],
            )
        )
    return entries
