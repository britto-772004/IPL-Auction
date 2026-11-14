from typing import Any

from bson import ObjectId
from pymongo import ReturnDocument
from pymongo.asynchronous.database import AsyncDatabase

from backend.core.constants import AuctionStatus, Collection, LineupStatus
from backend.core.exceptions import BusinessRuleError, ForbiddenError
from backend.core.ids import parse_object_id
from backend.core.time import utc_now
from backend.modules.lineups.schemas import LineupOut, LineupUpdate
from backend.modules.participants.dependencies import RoomActor
from backend.modules.squads.service import get_room_team_doc, squad_players

PLAYING_XI_SIZE = 11


def lineup_out(room_team: dict[str, Any], lineup: dict[str, Any] | None) -> LineupOut:
    if not lineup:
        return LineupOut(
            room_team_id=str(room_team["_id"]),
            team_id=str(room_team["team_id"]),
            playing_xi=[],
            impact_player_id=None,
            status=LineupStatus.NOT_STARTED,
        )
    return LineupOut(
        room_team_id=str(room_team["_id"]),
        team_id=str(room_team["team_id"]),
        playing_xi=[str(player_id) for player_id in lineup["playing_xi"]],
        impact_player_id=(
            str(lineup["impact_player_id"]) if lineup.get("impact_player_id") else None
        ),
        status=lineup["status"],
        submitted_by=str(lineup["submitted_by"])
        if lineup.get("submitted_by")
        else None,
        submitted_at=lineup.get("submitted_at"),
        updated_at=lineup.get("updated_at"),
    )


async def _lineup_doc(
    db: AsyncDatabase, room_id: ObjectId, room_team_id: ObjectId
) -> dict[str, Any] | None:
    return await db[Collection.TEAM_LINEUPS].find_one(
        {"room_id": room_id, "room_team_id": room_team_id}
    )


async def get_lineup(
    db: AsyncDatabase, room: dict[str, Any], team_id: ObjectId
) -> LineupOut:
    room_team = await get_room_team_doc(db, room["_id"], team_id)
    return lineup_out(room_team, await _lineup_doc(db, room["_id"], room_team["_id"]))


def _require_editable(
    actor: RoomActor, team_id: ObjectId, status: LineupStatus
) -> None:
    if actor.room["auction_state"]["status"] != AuctionStatus.COMPLETED:
        raise BusinessRuleError("Lineups open once the auction is completed")
    if not actor.can_manage_team(team_id):
        raise ForbiddenError("Only this team's manager or an admin can edit the lineup")
    if status == LineupStatus.LOCKED:
        raise BusinessRuleError("This lineup is locked by the admin")
    if status == LineupStatus.SUBMITTED and not actor.is_admin:
        raise BusinessRuleError("This lineup was submitted; ask the admin to reopen it")


async def _validated_selection(
    db: AsyncDatabase,
    room_id: ObjectId,
    team_id: ObjectId,
    data: LineupUpdate,
    require_complete: bool,
) -> tuple[list[ObjectId], ObjectId | None]:
    squad_ids = {doc["_id"] for doc in await squad_players(db, room_id, team_id)}
    playing_xi = [parse_object_id(value, "Player") for value in data.playing_xi]
    impact = (
        parse_object_id(data.impact_player_id, "Player")
        if data.impact_player_id
        else None
    )

    outside = [
        player for player in [*playing_xi, impact] if player and player not in squad_ids
    ]
    if outside:
        raise BusinessRuleError(
            "Every selected player must be from your purchased squad"
        )
    if impact and impact in playing_xi:
        raise BusinessRuleError("The impact player must not be in the playing XI")
    if require_complete:
        if len(squad_ids) < PLAYING_XI_SIZE + 1:
            raise BusinessRuleError(
                "Your squad needs at least 12 players to submit a lineup"
            )
        if len(playing_xi) != PLAYING_XI_SIZE:
            raise BusinessRuleError("Select exactly 11 players for the playing XI")
        if not impact:
            raise BusinessRuleError("Select one impact player")
    return playing_xi, impact


async def _save(
    db: AsyncDatabase,
    actor: RoomActor,
    team_id: ObjectId,
    data: LineupUpdate,
    status: LineupStatus,
) -> LineupOut:
    room = actor.room
    room_team = await get_room_team_doc(db, room["_id"], team_id)
    existing = await _lineup_doc(db, room["_id"], room_team["_id"])
    current_status = (
        LineupStatus(existing["status"]) if existing else LineupStatus.NOT_STARTED
    )
    _require_editable(actor, team_id, current_status)

    playing_xi, impact = await _validated_selection(
        db,
        room["_id"],
        team_id,
        data,
        require_complete=status == LineupStatus.SUBMITTED,
    )
    now = utc_now()
    fields: dict[str, Any] = {
        "playing_xi": playing_xi,
        "impact_player_id": impact,
        "status": status.value,
        "updated_at": now,
    }
    if status == LineupStatus.SUBMITTED:
        fields.update(submitted_by=actor.actor_id, submitted_at=now)

    lineup = await db[Collection.TEAM_LINEUPS].find_one_and_update(
        {"room_id": room["_id"], "room_team_id": room_team["_id"]},
        {
            "$set": fields,
            "$setOnInsert": {
                "room_id": room["_id"],
                "room_team_id": room_team["_id"],
            },
        },
        upsert=True,
        return_document=ReturnDocument.AFTER,
    )
    return lineup_out(room_team, lineup)


async def save_draft(
    db: AsyncDatabase, actor: RoomActor, team_id: ObjectId, data: LineupUpdate
) -> LineupOut:
    return await _save(db, actor, team_id, data, LineupStatus.DRAFT)


async def submit(
    db: AsyncDatabase, actor: RoomActor, team_id: ObjectId, data: LineupUpdate
) -> LineupOut:
    return await _save(db, actor, team_id, data, LineupStatus.SUBMITTED)


async def set_status(
    db: AsyncDatabase, actor: RoomActor, team_id: ObjectId, status: LineupStatus
) -> LineupOut:
    actor.require_admin()
    room = actor.room
    room_team = await get_room_team_doc(db, room["_id"], team_id)
    existing = await _lineup_doc(db, room["_id"], room_team["_id"])
    if not existing:
        raise BusinessRuleError("This team has not started a lineup yet")
    current = LineupStatus(existing["status"])
    if status == LineupStatus.LOCKED and current != LineupStatus.SUBMITTED:
        raise BusinessRuleError("Only submitted lineups can be locked")
    if status == LineupStatus.DRAFT and current not in (
        LineupStatus.SUBMITTED,
        LineupStatus.LOCKED,
    ):
        raise BusinessRuleError("Only submitted or locked lineups can be reopened")
    lineup = await db[Collection.TEAM_LINEUPS].find_one_and_update(
        {"_id": existing["_id"]},
        {"$set": {"status": status.value, "updated_at": utc_now()}},
        return_document=ReturnDocument.AFTER,
    )
    return lineup_out(room_team, lineup)
