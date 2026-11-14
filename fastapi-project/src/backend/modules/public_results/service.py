from datetime import datetime
from typing import Any

from bson import ObjectId
from pydantic import BaseModel
from pymongo import DESCENDING
from pymongo.asynchronous.database import AsyncDatabase

from backend.core.constants import (
    AuctionStatus,
    Collection,
    LineupStatus,
    PlayerCategory,
    RoomPlayerStatus,
)
from backend.core.exceptions import NotFoundError
from backend.core.ids import parse_object_id
from backend.modules.auction.queries import leaderboard
from backend.modules.auction.schemas import LeaderboardEntry
from backend.modules.auction_rooms.schemas import (
    RoomPlayerOut,
    RoomSettings,
    RoomTeamOut,
)
from backend.modules.auction_rooms.serializers import load_room_teams, room_player_out
from backend.modules.squads.service import squad_players

PUBLIC_LINEUP_STATUSES = {LineupStatus.SUBMITTED.value, LineupStatus.LOCKED.value}


class PublicRoom(BaseModel):
    id: str
    room_name: str
    status: AuctionStatus
    settings: RoomSettings
    completed_at: datetime | None


class PublicTotals(BaseModel):
    teams: int
    players_sold: int
    players_unsold: int
    total_spent: int
    highest_sale: int | None


class PublicSummary(BaseModel):
    room: PublicRoom
    totals: PublicTotals
    category_distribution: dict[PlayerCategory, int]
    top_buys: list[LeaderboardEntry]
    sold: list[RoomPlayerOut]
    unsold: list[RoomPlayerOut]


class PublicLineup(BaseModel):
    status: LineupStatus
    playing_xi: list[RoomPlayerOut]
    impact_player: RoomPlayerOut | None


class PublicTeam(BaseModel):
    team: RoomTeamOut
    lineup: PublicLineup | None


class PublicTeamDetail(PublicTeam):
    players: list[RoomPlayerOut]
    by_category: dict[PlayerCategory, list[RoomPlayerOut]]


async def completed_room(db: AsyncDatabase, room_id: str) -> dict[str, Any]:
    room = await db[Collection.AUCTION_ROOMS].find_one(
        {"_id": parse_object_id(room_id, "Auction room")}
    )
    if not room or room["auction_state"]["status"] != AuctionStatus.COMPLETED:
        raise NotFoundError("Results for this auction are not available")
    return room


def _public_room(room: dict[str, Any]) -> PublicRoom:
    return PublicRoom(
        id=str(room["_id"]),
        room_name=room["room_name"],
        status=room["auction_state"]["status"],
        settings=room["settings"],
        completed_at=room.get("completed_at"),
    )


async def summary(db: AsyncDatabase, room: dict[str, Any]) -> PublicSummary:
    players = await (
        db[Collection.ROOM_PLAYERS]
        .find(
            {
                "room_id": room["_id"],
                "status": {
                    "$in": [RoomPlayerStatus.SOLD.value, RoomPlayerStatus.UNSOLD.value]
                },
            }
        )
        .sort("sale.sold_price", DESCENDING)
        .to_list()
    )
    sold = [room_player_out(doc) for doc in players if doc["status"] == "sold"]
    unsold = [room_player_out(doc) for doc in players if doc["status"] == "unsold"]
    distribution = {category: 0 for category in PlayerCategory}
    for player in sold:
        distribution[player.player_snapshot.category] += 1
    team_count = await db[Collection.ROOM_TEAMS].count_documents(
        {"room_id": room["_id"]}
    )
    prices = [player.sale.sold_price for player in sold if player.sale]

    return PublicSummary(
        room=_public_room(room),
        totals=PublicTotals(
            teams=team_count,
            players_sold=len(sold),
            players_unsold=len(unsold),
            total_spent=sum(prices),
            highest_sale=max(prices) if prices else None,
        ),
        category_distribution=distribution,
        top_buys=await leaderboard(db, room["_id"], 10),
        sold=sold,
        unsold=unsold,
    )


async def _public_lineup(
    db: AsyncDatabase,
    room_id: ObjectId,
    room_team_id: ObjectId,
    players_by_id: dict[ObjectId, RoomPlayerOut],
) -> PublicLineup | None:
    lineup = await db[Collection.TEAM_LINEUPS].find_one(
        {"room_id": room_id, "room_team_id": room_team_id}
    )
    if not lineup or lineup["status"] not in PUBLIC_LINEUP_STATUSES:
        return None
    impact_id = lineup.get("impact_player_id")
    return PublicLineup(
        status=lineup["status"],
        playing_xi=[
            players_by_id[player_id]
            for player_id in lineup["playing_xi"]
            if player_id in players_by_id
        ],
        impact_player=players_by_id.get(impact_id) if impact_id else None,
    )


async def _team_players(
    db: AsyncDatabase, room_id: ObjectId, team_id: ObjectId
) -> tuple[list[RoomPlayerOut], dict[ObjectId, RoomPlayerOut]]:
    docs = await squad_players(db, room_id, team_id)
    players = [room_player_out(doc) for doc in docs]
    return players, {
        doc["_id"]: player for doc, player in zip(docs, players, strict=True)
    }


async def teams(db: AsyncDatabase, room: dict[str, Any]) -> list[PublicTeam]:
    result = []
    for team in await load_room_teams(db, room):
        _, by_id = await _team_players(db, room["_id"], ObjectId(team.team_id))
        lineup = await _public_lineup(db, room["_id"], ObjectId(team.id), by_id)
        result.append(PublicTeam(team=team, lineup=lineup))
    return result


async def team_detail(
    db: AsyncDatabase, room: dict[str, Any], team_id: str
) -> PublicTeamDetail:
    team_object_id = parse_object_id(team_id, "Team")
    team = next(
        (
            entry
            for entry in await load_room_teams(db, room)
            if entry.team_id == str(team_object_id)
        ),
        None,
    )
    if not team:
        raise NotFoundError("Team not found in this auction")
    players, by_id = await _team_players(db, room["_id"], team_object_id)
    by_category: dict[PlayerCategory, list[RoomPlayerOut]] = {
        category: [] for category in PlayerCategory
    }
    for player in players:
        by_category[player.player_snapshot.category].append(player)
    return PublicTeamDetail(
        team=team,
        lineup=await _public_lineup(db, room["_id"], ObjectId(team.id), by_id),
        players=players,
        by_category=by_category,
    )
