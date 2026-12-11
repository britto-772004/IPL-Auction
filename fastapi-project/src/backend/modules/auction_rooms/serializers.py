from typing import Any

from pymongo.asynchronous.client_session import AsyncClientSession
from pymongo.asynchronous.database import AsyncDatabase

from backend.core.constants import AuctionStatus, Collection
from backend.modules.auction_rooms.schemas import (
    AccessOut,
    AuctionStateOut,
    Eligibility,
    RoomCounts,
    RoomOut,
    RoomPlayerOut,
    RoomTeamOut,
)


def default_auction_state() -> dict[str, Any]:
    return {
        "status": AuctionStatus.DRAFT.value,
        "current_player_id": None,
        "current_bid": None,
        "current_bid_team_id": None,
        "current_bid_participant_id": None,
        "bid_count": 0,
        "timer_started_at": None,
        "timer_deadline_at": None,
        "paused_remaining_ms": None,
        "next_player_at": None,
        "last_result": None,
        "version": 0,
    }


def auction_state_out(room: dict[str, Any]) -> AuctionStateOut:
    return AuctionStateOut.model_validate(room["auction_state"])


def room_out(room: dict[str, Any], counts: RoomCounts | None = None) -> RoomOut:
    return RoomOut.model_validate(
        {
            **room,
            "access": AccessOut(
                is_private=room["access"]["is_private"],
                require_approval=room["access"]["require_approval"],
            ),
            "auction_state": auction_state_out(room),
            "player_order_mode": room["player_order"]["mode"],
            "counts": counts or RoomCounts(),
        }
    )


def eligibility(room_team: dict[str, Any], settings: dict[str, Any]) -> Eligibility:
    squad = room_team["squad"]
    issues = []
    if squad["total_players"] < settings["minimum_players"]:
        issues.append(
            f"Needs at least {settings['minimum_players']} players "
            f"(has {squad['total_players']})"
        )
    if squad["total_players"] > settings["maximum_players"]:
        issues.append(f"Exceeds the maximum of {settings['maximum_players']} players")
    if squad["foreign_players"] > settings["maximum_foreign_players"]:
        issues.append(
            f"Exceeds the overseas limit of {settings['maximum_foreign_players']}"
        )
    return Eligibility(is_eligible=not issues, issues=issues)


def room_team_out(
    room_team: dict[str, Any], team: dict[str, Any], settings: dict[str, Any]
) -> RoomTeamOut:
    return RoomTeamOut(
        id=str(room_team["_id"]),
        team_id=str(team["_id"]),
        name=team["name"],
        short_name=team["short_name"],
        logo_url=room_team.get("logo_override") or team.get("logo_url"),
        home_ground=team["home_ground"],
        primary_color=team["primary_color"],
        secondary_color=team["secondary_color"],
        purse=room_team["purse"],
        squad=room_team["squad"],
        category_counts=room_team["category_counts"],
        status=room_team["status"],
        eligibility=eligibility(room_team, settings),
    )


async def load_room_teams(
    db: AsyncDatabase,
    room: dict[str, Any],
    session: AsyncClientSession | None = None,
) -> list[RoomTeamOut]:
    room_teams = await (
        db[Collection.ROOM_TEAMS]
        .find({"room_id": room["_id"]}, session=session)
        .sort("created_at", 1)
        .to_list()
    )
    team_ids = [room_team["team_id"] for room_team in room_teams]
    teams = {
        team["_id"]: team
        async for team in db[Collection.TEAMS].find(
            {"_id": {"$in": team_ids}}, session=session
        )
    }
    return [
        room_team_out(room_team, teams[room_team["team_id"]], room["settings"])
        for room_team in room_teams
        if room_team["team_id"] in teams
    ]


async def load_room_team(
    db: AsyncDatabase,
    room: dict[str, Any],
    room_team: dict[str, Any],
    session: AsyncClientSession | None = None,
) -> RoomTeamOut:
    team = await db[Collection.TEAMS].find_one(
        {"_id": room_team["team_id"]}, session=session
    )
    return room_team_out(room_team, team or {}, room["settings"])


def room_player_out(room_player: dict[str, Any]) -> RoomPlayerOut:
    return RoomPlayerOut.model_validate(room_player)
