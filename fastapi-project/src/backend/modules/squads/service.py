from typing import Any

from bson import ObjectId
from pydantic import BaseModel
from pymongo import DESCENDING
from pymongo.asynchronous.database import AsyncDatabase

from backend.core.constants import Collection, PlayerCategory, RoomPlayerStatus
from backend.core.exceptions import NotFoundError
from backend.modules.auction_rooms.schemas import RoomPlayerOut, RoomTeamOut
from backend.modules.auction_rooms.serializers import load_room_team, room_player_out


class SquadOut(BaseModel):
    team: RoomTeamOut
    players: list[RoomPlayerOut]
    by_category: dict[PlayerCategory, list[RoomPlayerOut]]


async def get_room_team_doc(
    db: AsyncDatabase, room_id: ObjectId, team_id: ObjectId
) -> dict[str, Any]:
    room_team = await db[Collection.ROOM_TEAMS].find_one(
        {"room_id": room_id, "team_id": team_id}
    )
    if not room_team:
        raise NotFoundError("Team is not part of this auction")
    return room_team


async def squad_players(
    db: AsyncDatabase, room_id: ObjectId, team_id: ObjectId
) -> list[dict[str, Any]]:
    return await (
        db[Collection.ROOM_PLAYERS]
        .find(
            {
                "room_id": room_id,
                "status": RoomPlayerStatus.SOLD.value,
                "sale.team_id": team_id,
            }
        )
        .sort("sale.sold_price", DESCENDING)
        .to_list()
    )


async def get_squad(
    db: AsyncDatabase, room: dict[str, Any], team_id: ObjectId
) -> SquadOut:
    room_team = await get_room_team_doc(db, room["_id"], team_id)
    players = [
        room_player_out(doc) for doc in await squad_players(db, room["_id"], team_id)
    ]
    by_category: dict[PlayerCategory, list[RoomPlayerOut]] = {
        category: [] for category in PlayerCategory
    }
    for player in players:
        by_category[player.player_snapshot.category].append(player)
    return SquadOut(
        team=await load_room_team(db, room, room_team),
        players=players,
        by_category=by_category,
    )
