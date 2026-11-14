from fastapi import APIRouter
from pydantic import BaseModel
from pymongo import DESCENDING

from backend.core.constants import AuctionStatus, Collection, PlayerCategory
from backend.modules.auction_rooms.schemas import RoomOut
from backend.modules.auction_rooms.serializers import room_out
from backend.modules.auction_rooms.service import room_counts
from backend.modules.auth.dependencies import CurrentAdmin, Db

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


class EntityCounts(BaseModel):
    total: int
    active: int


class DashboardSummary(BaseModel):
    teams: EntityCounts
    players: EntityCounts
    players_by_category: dict[PlayerCategory, int]
    overseas_players: int
    rooms_by_status: dict[AuctionStatus, int]
    recent_rooms: list[RoomOut]


@router.get("/summary", response_model=DashboardSummary)
async def summary(_: CurrentAdmin, db: Db) -> DashboardSummary:
    teams = db[Collection.TEAMS]
    players = db[Collection.PLAYERS]

    by_category = {category: 0 for category in PlayerCategory}
    async for row in await players.aggregate(
        [
            {"$match": {"is_active": True}},
            {"$group": {"_id": "$category", "count": {"$sum": 1}}},
        ]
    ):
        by_category[PlayerCategory(row["_id"])] = row["count"]

    rooms_by_status = {status: 0 for status in AuctionStatus}
    async for row in await db[Collection.AUCTION_ROOMS].aggregate(
        [{"$group": {"_id": "$auction_state.status", "count": {"$sum": 1}}}]
    ):
        rooms_by_status[AuctionStatus(row["_id"])] = row["count"]

    recent = await (
        db[Collection.AUCTION_ROOMS]
        .find()
        .sort("created_at", DESCENDING)
        .limit(5)
        .to_list()
    )
    return DashboardSummary(
        teams=EntityCounts(
            total=await teams.count_documents({}),
            active=await teams.count_documents({"is_active": True}),
        ),
        players=EntityCounts(
            total=await players.count_documents({}),
            active=await players.count_documents({"is_active": True}),
        ),
        players_by_category=by_category,
        overseas_players=await players.count_documents(
            {"is_active": True, "country": {"$ne": "India"}}
        ),
        rooms_by_status=rooms_by_status,
        recent_rooms=[
            room_out(room, await room_counts(db, room["_id"])) for room in recent
        ],
    )
