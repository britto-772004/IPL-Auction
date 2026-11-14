from typing import Any

from bson import ObjectId
from pymongo.asynchronous.database import AsyncDatabase

from backend.core.constants import (
    AuctionEventType,
    AuctionStatus,
    Collection,
    ParticipantRole,
)
from backend.core.exceptions import (
    BusinessRuleError,
    ForbiddenError,
    NotFoundError,
    UnauthorizedError,
)
from backend.core.ids import parse_object_id
from backend.core.rate_limit import FailureRateLimiter
from backend.core.security import generate_secret_token, hash_token, verify_password
from backend.core.time import utc_now
from backend.modules.auction.events import PARTICIPANT_UPDATED, record_event
from backend.modules.auction_rooms.invites import parse_invite
from backend.modules.participants.schemas import (
    JoinRequest,
    LookupTeam,
    ParticipantOut,
    ParticipantUpdate,
    RoomLookupOut,
)
from backend.websocket.events import publish_events
from backend.websocket.manager import manager

JOINABLE_STATUSES = {
    AuctionStatus.WAITING,
    AuctionStatus.LIVE,
    AuctionStatus.PAUSED,
    AuctionStatus.COMPLETED,
}
_secret_limiter = FailureRateLimiter(
    10, 300, "Too many incorrect room secrets. Try again later."
)


async def _room_team_ids(db: AsyncDatabase, room_id: ObjectId) -> set[ObjectId]:
    return {
        doc["team_id"]
        async for doc in db[Collection.ROOM_TEAMS].find(
            {"room_id": room_id}, {"team_id": 1}
        )
    }


async def lookup_room(
    db: AsyncDatabase, room_code: str, invite_token: str | None
) -> RoomLookupOut:
    room = await db[Collection.AUCTION_ROOMS].find_one(
        {"room_code": room_code.strip().upper()}
    )
    if not room or room["auction_state"]["status"] in (
        AuctionStatus.DRAFT,
        AuctionStatus.CANCELLED,
    ):
        raise NotFoundError("This room does not exist or is not open yet")

    team_ids = list(await _room_team_ids(db, room["_id"]))
    teams = await db[Collection.TEAMS].find({"_id": {"$in": team_ids}}).to_list()
    invite = parse_invite(room, invite_token) if invite_token else None
    return RoomLookupOut(
        id=str(room["_id"]),
        room_name=room["room_name"],
        room_code=room["room_code"],
        status=room["auction_state"]["status"],
        is_private=room["access"]["is_private"],
        require_approval=room["access"]["require_approval"],
        teams=[
            LookupTeam(
                team_id=str(team["_id"]),
                name=team["name"],
                short_name=team["short_name"],
                logo_url=team.get("logo_url"),
                primary_color=team["primary_color"],
            )
            for team in sorted(teams, key=lambda team: team["name"])
        ],
        invite_role=invite.role if invite else None,
        invite_team_id=str(invite.team_id) if invite and invite.team_id else None,
    )


async def join_room(
    db: AsyncDatabase, room: dict[str, Any], data: JoinRequest, client_ip: str
) -> tuple[dict[str, Any], str]:
    if AuctionStatus(room["auction_state"]["status"]) not in JOINABLE_STATUSES:
        raise BusinessRuleError("This room is not open for joining")

    role = data.role
    team_id: ObjectId | None = None
    approved = True

    if data.invite_token:
        invite = parse_invite(room, data.invite_token)
        if not invite:
            raise UnauthorizedError("This invite link is invalid or has been replaced")
        role, team_id = invite.role, invite.team_id
    else:
        if room["access"]["is_private"]:
            key = f"{client_ip}:{room['_id']}"
            _secret_limiter.check(key)
            secret_hash = room["access"].get("secret_hash")
            if (
                not data.room_secret
                or not secret_hash
                or not verify_password(secret_hash, data.room_secret)
            ):
                _secret_limiter.record_failure(key)
                raise UnauthorizedError("Incorrect room secret")
            _secret_limiter.reset(key)
        if role == ParticipantRole.AUCTIONEER:
            raise ForbiddenError(
                "Auctioneers must join with the auctioneer invite link"
            )
        if role == ParticipantRole.TEAM_MANAGER:
            team_id = parse_object_id(data.team_id or "", "Team")
            approved = not room["access"]["require_approval"]

    if team_id and team_id not in await _room_team_ids(db, room["_id"]):
        raise BusinessRuleError("That team is not part of this auction")

    token = generate_secret_token()
    now = utc_now()
    participant = {
        "room_id": room["_id"],
        "display_name": data.display_name,
        "role": role.value,
        "team_id": team_id,
        "is_approved": approved,
        "session_token_hash": hash_token(token),
        "is_connected": False,
        "joined_at": now,
        "last_seen_at": now,
    }
    result = await db[Collection.ROOM_PARTICIPANTS].insert_one(participant)
    participant["_id"] = result.inserted_id

    event = await record_event(
        db,
        room["_id"],
        AuctionEventType.PARTICIPANT_JOINED,
        participant["_id"],
        {
            "participant": ParticipantOut.model_validate(participant).model_dump(
                mode="json"
            )
        },
    )
    await publish_events(db, [event])
    return participant, token


async def list_participants(
    db: AsyncDatabase, room_id: ObjectId
) -> list[dict[str, Any]]:
    return await (
        db[Collection.ROOM_PARTICIPANTS]
        .find({"room_id": room_id}, {"session_token_hash": 0})
        .sort("joined_at", 1)
        .to_list()
    )


async def update_participant(
    db: AsyncDatabase,
    room: dict[str, Any],
    participant_id: ObjectId,
    data: ParticipantUpdate,
    actor_id: ObjectId,
) -> dict[str, Any]:
    participant = await db[Collection.ROOM_PARTICIPANTS].find_one(
        {"_id": participant_id, "room_id": room["_id"]}
    )
    if not participant:
        raise NotFoundError("Participant not found")

    changes = data.model_dump(exclude_unset=True)
    role = ParticipantRole(changes.get("role", participant["role"]))
    if "team_id" in changes:
        team_id = (
            parse_object_id(changes["team_id"], "Team") if changes["team_id"] else None
        )
    else:
        team_id = participant.get("team_id")
    if role != ParticipantRole.TEAM_MANAGER:
        team_id = None
    elif not team_id:
        raise BusinessRuleError("Team managers must be assigned to a team")
    elif team_id not in await _room_team_ids(db, room["_id"]):
        raise BusinessRuleError("That team is not part of this auction")

    update: dict[str, Any] = {"role": role.value, "team_id": team_id}
    if data.display_name is not None:
        update["display_name"] = data.display_name
    if data.is_approved is not None:
        update["is_approved"] = data.is_approved

    updated = await db[Collection.ROOM_PARTICIPANTS].find_one_and_update(
        {"_id": participant_id},
        {"$set": update},
        projection={"session_token_hash": 0},
        return_document=True,
    )
    event = await record_event(
        db,
        room["_id"],
        PARTICIPANT_UPDATED,
        actor_id,
        {"participant": ParticipantOut.model_validate(updated).model_dump(mode="json")},
    )
    await publish_events(db, [event])
    return updated


async def remove_participant(
    db: AsyncDatabase,
    room: dict[str, Any],
    participant_id: ObjectId,
    actor_id: ObjectId,
) -> None:
    participant = await db[Collection.ROOM_PARTICIPANTS].find_one_and_delete(
        {"_id": participant_id, "room_id": room["_id"]}
    )
    if not participant:
        raise NotFoundError("Participant not found")
    await manager.close_participant(str(room["_id"]), str(participant_id))
    payload = ParticipantOut.model_validate(participant).model_dump(mode="json")
    event = await record_event(
        db,
        room["_id"],
        PARTICIPANT_UPDATED,
        actor_id,
        {"participant": payload, "removed": True},
    )
    await publish_events(db, [event])


async def set_connection_state(
    db: AsyncDatabase, participant_id: ObjectId, is_connected: bool
) -> dict[str, Any] | None:
    return await db[Collection.ROOM_PARTICIPANTS].find_one_and_update(
        {"_id": participant_id},
        {"$set": {"is_connected": is_connected, "last_seen_at": utc_now()}},
        projection={"session_token_hash": 0},
        return_document=True,
    )
