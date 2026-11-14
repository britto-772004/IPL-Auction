import random
import re
import secrets
from typing import Any

from bson import ObjectId
from pymongo import ASCENDING, DESCENDING
from pymongo.asynchronous.client_session import AsyncClientSession
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from backend.core.constants import (
    AuctionEventType,
    AuctionStatus,
    Collection,
    ParticipantRole,
    PlayerCategory,
    PlayerOrderMode,
    RoomPlayerStatus,
)
from backend.core.exceptions import BusinessRuleError, ConflictError, NotFoundError
from backend.core.pagination import PageParams
from backend.core.security import hash_password
from backend.core.time import utc_now
from backend.core.transactions import run_in_transaction
from backend.modules.auction.events import ROOM_UPDATED, record_event
from backend.modules.auction.queries import get_room
from backend.modules.auction_rooms import invites
from backend.modules.auction_rooms.schemas import (
    InviteOut,
    InvitesOut,
    RoomCounts,
    RoomCreate,
    RoomUpdate,
)
from backend.modules.auction_rooms.serializers import default_auction_state
from backend.utils.validators import is_overseas
from backend.websocket.events import publish_events
from backend.websocket.manager import manager

ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
SETUP_STATUSES = (AuctionStatus.DRAFT, AuctionStatus.WAITING)
CLOSED_STATUSES = (AuctionStatus.COMPLETED, AuctionStatus.CANCELLED)
MAX_TEAMS_PER_ROOM = 20
CATEGORY_ORDER = {
    PlayerCategory.BATSMAN: 0,
    PlayerCategory.WICKET_KEEPER: 1,
    PlayerCategory.ALL_ROUNDER: 2,
    PlayerCategory.BOWLER: 3,
}


def room_status(room: dict[str, Any]) -> AuctionStatus:
    return AuctionStatus(room["auction_state"]["status"])


def require_status(
    room: dict[str, Any], allowed: tuple[AuctionStatus, ...], action: str
) -> None:
    if room_status(room) not in allowed:
        readable = ", ".join(status.value for status in allowed)
        raise BusinessRuleError(
            f"Cannot {action} while the room is {room_status(room).value} "
            f"(allowed: {readable})"
        )


def _room_code() -> str:
    return "".join(secrets.choice(ROOM_CODE_ALPHABET) for _ in range(8))


async def room_counts(db: AsyncDatabase, room_id: ObjectId) -> RoomCounts:
    return RoomCounts(
        teams=await db[Collection.ROOM_TEAMS].count_documents({"room_id": room_id}),
        players=await db[Collection.ROOM_PLAYERS].count_documents({"room_id": room_id}),
        participants=await db[Collection.ROOM_PARTICIPANTS].count_documents(
            {"room_id": room_id}
        ),
    )


async def create_room(
    db: AsyncDatabase, admin: dict[str, Any], data: RoomCreate
) -> dict[str, Any]:
    now = utc_now()
    room = {
        "room_name": data.room_name,
        "created_by": admin["_id"],
        "access": {
            "is_private": data.is_private,
            "secret_hash": hash_password(data.room_secret)
            if data.room_secret
            else None,
            "require_approval": data.require_approval,
            "invite_version": 0,
        },
        "settings": data.settings.model_dump(),
        "auction_state": default_auction_state(),
        "player_order": {"mode": data.player_order_mode.value},
        "created_at": now,
        "updated_at": now,
    }
    for _ in range(10):
        room["room_code"] = _room_code()
        try:
            result = await db[Collection.AUCTION_ROOMS].insert_one(room)
            break
        except DuplicateKeyError:
            room.pop("_id", None)
    else:
        raise ConflictError("Could not generate a unique room code; try again")
    room["_id"] = result.inserted_id
    await record_event(db, room["_id"], AuctionEventType.ROOM_CREATED, admin["_id"], {})
    return room


async def list_rooms(
    db: AsyncDatabase,
    page: PageParams,
    status: AuctionStatus | None,
    q: str | None,
) -> tuple[list[tuple[dict[str, Any], RoomCounts]], int]:
    query: dict[str, Any] = {}
    if status:
        query["auction_state.status"] = status.value
    if q:
        query["room_name"] = {"$regex": re.escape(q.strip()), "$options": "i"}
    rooms = await (
        db[Collection.AUCTION_ROOMS]
        .find(query)
        .sort("created_at", DESCENDING)
        .skip(page.skip)
        .limit(page.page_size)
        .to_list()
    )
    total = await db[Collection.AUCTION_ROOMS].count_documents(query)
    return [(room, await room_counts(db, room["_id"])) for room in rooms], total


async def _publish_room_updated(
    db: AsyncDatabase, room_id: ObjectId, actor_id: ObjectId | None
) -> None:
    event = await record_event(db, room_id, ROOM_UPDATED, actor_id, {})
    await publish_events(db, [event])


async def update_room(
    db: AsyncDatabase, room: dict[str, Any], data: RoomUpdate, actor_id: ObjectId
) -> dict[str, Any]:
    require_status(
        room, (*SETUP_STATUSES, AuctionStatus.LIVE, AuctionStatus.PAUSED), "edit"
    )
    changes: dict[str, Any] = {}
    if data.room_name is not None:
        changes["room_name"] = data.room_name
    if data.require_approval is not None:
        changes["access.require_approval"] = data.require_approval
    if data.room_secret:
        changes["access.secret_hash"] = hash_password(data.room_secret)
    if data.is_private is not None:
        has_secret = bool(data.room_secret or room["access"].get("secret_hash"))
        if data.is_private and not has_secret:
            raise BusinessRuleError("Set a room secret before making the room private")
        changes["access.is_private"] = data.is_private

    if data.settings is not None or data.player_order_mode is not None:
        require_status(room, SETUP_STATUSES, "change auction settings")
    if data.player_order_mode is not None:
        changes["player_order.mode"] = data.player_order_mode.value
    if data.settings is not None:
        changes["settings"] = data.settings.model_dump()

    if not changes:
        return room
    changes["updated_at"] = utc_now()

    async def apply(session: AsyncClientSession) -> dict[str, Any]:
        updated = await db[Collection.AUCTION_ROOMS].find_one_and_update(
            {"_id": room["_id"]},
            {"$set": changes},
            return_document=True,
            session=session,
        )
        if data.settings is not None:
            purse = data.settings.total_purse
            await db[Collection.ROOM_TEAMS].update_many(
                {"room_id": room["_id"]},
                {
                    "$set": {
                        "purse.initial_amount": purse,
                        "purse.remaining_amount": purse,
                        "purse.spent_amount": 0,
                        "updated_at": changes["updated_at"],
                    }
                },
                session=session,
            )
        return updated

    updated = await run_in_transaction(db, apply)
    await _publish_room_updated(db, room["_id"], actor_id)
    return updated


async def delete_room(db: AsyncDatabase, room: dict[str, Any]) -> None:
    require_status(room, (AuctionStatus.DRAFT, AuctionStatus.CANCELLED), "delete")
    room_id = room["_id"]

    async def apply(session: AsyncClientSession) -> None:
        for collection in (
            Collection.ROOM_TEAMS,
            Collection.ROOM_PLAYERS,
            Collection.ROOM_PARTICIPANTS,
            Collection.BIDS,
            Collection.AUCTION_EVENTS,
            Collection.TEAM_LINEUPS,
        ):
            await db[collection].delete_many({"room_id": room_id}, session=session)
        await db[Collection.AUCTION_ROOMS].delete_one({"_id": room_id}, session=session)

    await run_in_transaction(db, apply)
    await manager.close_room(str(room_id))


def _new_room_team(room: dict[str, Any], team_id: ObjectId) -> dict[str, Any]:
    now = utc_now()
    purse = room["settings"]["total_purse"]
    return {
        "room_id": room["_id"],
        "team_id": team_id,
        "logo_override": None,
        "purse": {
            "initial_amount": purse,
            "remaining_amount": purse,
            "spent_amount": 0,
        },
        "squad": {"total_players": 0, "indian_players": 0, "foreign_players": 0},
        "category_counts": {category.value: 0 for category in PlayerCategory},
        "status": "active",
        "created_at": now,
        "updated_at": now,
    }


async def add_teams(
    db: AsyncDatabase,
    room: dict[str, Any],
    team_ids: list[ObjectId],
    actor_id: ObjectId,
) -> int:
    require_status(room, SETUP_STATUSES, "add teams")
    teams = (
        await db[Collection.TEAMS]
        .find({"_id": {"$in": team_ids}, "is_active": True}, {"_id": 1})
        .to_list()
    )
    found = {team["_id"] for team in teams}
    missing = [str(team_id) for team_id in team_ids if team_id not in found]
    if missing:
        raise BusinessRuleError("Some teams do not exist or are inactive", missing)

    existing = {
        doc["team_id"]
        async for doc in db[Collection.ROOM_TEAMS].find(
            {"room_id": room["_id"]}, {"team_id": 1}
        )
    }
    new_ids = [
        team_id for team_id in dict.fromkeys(team_ids) if team_id not in existing
    ]
    if len(existing) + len(new_ids) > MAX_TEAMS_PER_ROOM:
        raise BusinessRuleError(f"A room can have at most {MAX_TEAMS_PER_ROOM} teams")
    if new_ids:
        await db[Collection.ROOM_TEAMS].insert_many(
            [_new_room_team(room, team_id) for team_id in new_ids]
        )
        await _publish_room_updated(db, room["_id"], actor_id)
    return len(new_ids)


async def update_room_team(
    db: AsyncDatabase,
    room: dict[str, Any],
    team_id: ObjectId,
    logo_override: str | None,
    actor_id: ObjectId,
) -> dict[str, Any]:
    room_team = await db[Collection.ROOM_TEAMS].find_one_and_update(
        {"room_id": room["_id"], "team_id": team_id},
        {"$set": {"logo_override": logo_override or None, "updated_at": utc_now()}},
        return_document=True,
    )
    if not room_team:
        raise NotFoundError("Team is not part of this room")
    await _publish_room_updated(db, room["_id"], actor_id)
    return room_team


async def remove_team(
    db: AsyncDatabase, room: dict[str, Any], team_id: ObjectId, actor_id: ObjectId
) -> None:
    require_status(room, SETUP_STATUSES, "remove teams")

    async def apply(session: AsyncClientSession) -> None:
        result = await db[Collection.ROOM_TEAMS].delete_one(
            {"room_id": room["_id"], "team_id": team_id}, session=session
        )
        if not result.deleted_count:
            raise NotFoundError("Team is not part of this room")
        await db[Collection.ROOM_PARTICIPANTS].update_many(
            {"room_id": room["_id"], "team_id": team_id},
            {"$set": {"team_id": None, "role": ParticipantRole.SPECTATOR.value}},
            session=session,
        )

    await run_in_transaction(db, apply)
    await _publish_room_updated(db, room["_id"], actor_id)


def _snapshot(player: dict[str, Any]) -> dict[str, Any]:
    return {
        "full_name": player["full_name"],
        "short_name": player.get("short_name"),
        "country": player["country"],
        "is_overseas": is_overseas(player["country"]),
        "category": player["category"],
        "date_of_birth": player.get("date_of_birth"),
        "batting_style": player.get("batting_style"),
        "bowling_style": player.get("bowling_style"),
        "base_price": player["base_price"],
        "stats": player.get("stats", {}),
        "profile_image": player.get("profile_image"),
    }


def _sequential_key(snapshot: dict[str, Any]) -> tuple[int, int, str]:
    return (
        CATEGORY_ORDER.get(PlayerCategory(snapshot["category"]), 9),
        -snapshot["base_price"],
        snapshot["full_name"].lower(),
    )


async def _next_order(
    db: AsyncDatabase, room_id: ObjectId, session: AsyncClientSession | None = None
) -> int:
    last = await db[Collection.ROOM_PLAYERS].find_one(
        {"room_id": room_id},
        {"auction_order": 1},
        sort=[("auction_order", DESCENDING)],
        session=session,
    )
    return (last["auction_order"] + 1) if last else 1


async def add_players(
    db: AsyncDatabase,
    room: dict[str, Any],
    player_ids: list[ObjectId],
    all_active: bool,
    actor_id: ObjectId,
) -> int:
    require_status(room, SETUP_STATUSES, "add players")
    query: dict[str, Any] = {"is_active": True}
    if not all_active:
        query["_id"] = {"$in": player_ids}
    players = await db[Collection.PLAYERS].find(query).to_list()
    if not all_active and len(players) != len(set(player_ids)):
        raise BusinessRuleError("Some players do not exist or are inactive")

    existing = {
        doc["player_id"]
        async for doc in db[Collection.ROOM_PLAYERS].find(
            {"room_id": room["_id"]}, {"player_id": 1}
        )
    }
    new_players = [player for player in players if player["_id"] not in existing]
    if not new_players:
        return 0
    new_players.sort(key=lambda player: _sequential_key(_snapshot(player)))

    order = await _next_order(db, room["_id"])
    now = utc_now()
    documents = [
        {
            "room_id": room["_id"],
            "player_id": player["_id"],
            "player_snapshot": _snapshot(player),
            "auction_order": order + index,
            "status": RoomPlayerStatus.PENDING.value,
            "sale": None,
            "created_at": now,
            "updated_at": now,
        }
        for index, player in enumerate(new_players)
    ]
    await db[Collection.ROOM_PLAYERS].insert_many(documents)
    await _publish_room_updated(db, room["_id"], actor_id)
    return len(documents)


async def remove_room_player(
    db: AsyncDatabase,
    room: dict[str, Any],
    room_player_id: ObjectId,
    actor_id: ObjectId,
) -> None:
    require_status(room, SETUP_STATUSES, "remove players")
    result = await db[Collection.ROOM_PLAYERS].delete_one(
        {
            "_id": room_player_id,
            "room_id": room["_id"],
            "status": RoomPlayerStatus.PENDING.value,
        }
    )
    if not result.deleted_count:
        raise NotFoundError("Pending player not found in this room")
    await _publish_room_updated(db, room["_id"], actor_id)


async def set_player_order(
    db: AsyncDatabase,
    room: dict[str, Any],
    room_player_ids: list[ObjectId],
    actor_id: ObjectId,
) -> None:
    require_status(
        room, (*SETUP_STATUSES, AuctionStatus.LIVE, AuctionStatus.PAUSED), "reorder"
    )

    async def apply(session: AsyncClientSession) -> None:
        pending = (
            await db[Collection.ROOM_PLAYERS]
            .find(
                {"room_id": room["_id"], "status": RoomPlayerStatus.PENDING.value},
                {"_id": 1},
                session=session,
            )
            .to_list()
        )
        pending_ids = {doc["_id"] for doc in pending}
        if set(room_player_ids) != pending_ids or len(room_player_ids) != len(
            pending_ids
        ):
            raise BusinessRuleError(
                "The order must list every pending player exactly once"
            )
        start = await _next_order_after_settled(db, room["_id"], session)
        now = utc_now()
        for index, room_player_id in enumerate(room_player_ids):
            await db[Collection.ROOM_PLAYERS].update_one(
                {"_id": room_player_id},
                {"$set": {"auction_order": start + index, "updated_at": now}},
                session=session,
            )
        await db[Collection.AUCTION_ROOMS].update_one(
            {"_id": room["_id"]},
            {"$set": {"player_order.mode": PlayerOrderMode.MANUAL.value}},
            session=session,
        )

    await run_in_transaction(db, apply)
    await _publish_room_updated(db, room["_id"], actor_id)


async def _next_order_after_settled(
    db: AsyncDatabase, room_id: ObjectId, session: AsyncClientSession
) -> int:
    last = await db[Collection.ROOM_PLAYERS].find_one(
        {"room_id": room_id, "status": {"$ne": RoomPlayerStatus.PENDING.value}},
        {"auction_order": 1},
        sort=[("auction_order", DESCENDING)],
        session=session,
    )
    return (last["auction_order"] + 1) if last else 1


async def finalize_player_order(
    db: AsyncDatabase, room: dict[str, Any], session: AsyncClientSession
) -> None:
    mode = PlayerOrderMode(room["player_order"]["mode"])
    if mode == PlayerOrderMode.MANUAL:
        return
    pending = (
        await db[Collection.ROOM_PLAYERS]
        .find(
            {"room_id": room["_id"], "status": RoomPlayerStatus.PENDING.value},
            session=session,
        )
        .sort("auction_order", ASCENDING)
        .to_list()
    )
    if mode == PlayerOrderMode.SHUFFLED:
        random.SystemRandom().shuffle(pending)
    else:
        pending.sort(key=lambda doc: _sequential_key(doc["player_snapshot"]))
    start = await _next_order_after_settled(db, room["_id"], session)
    for index, doc in enumerate(pending):
        await db[Collection.ROOM_PLAYERS].update_one(
            {"_id": doc["_id"]},
            {"$set": {"auction_order": start + index}},
            session=session,
        )


async def get_invites(db: AsyncDatabase, room: dict[str, Any]) -> InvitesOut:
    room_teams = (
        await db[Collection.ROOM_TEAMS].find({"room_id": room["_id"]}).to_list()
    )
    teams = {
        team["_id"]: team
        async for team in db[Collection.TEAMS].find(
            {"_id": {"$in": [room_team["team_id"] for room_team in room_teams]}}
        )
    }
    entries = [
        InviteOut(
            team_id=None,
            team_name=None,
            role=ParticipantRole.AUCTIONEER,
            token=invites.auctioneer_invite(room),
        )
    ]
    for room_team in room_teams:
        team = teams.get(room_team["team_id"])
        if team:
            entries.append(
                InviteOut(
                    team_id=str(team["_id"]),
                    team_name=team["name"],
                    role=ParticipantRole.TEAM_MANAGER,
                    token=invites.team_invite(room, team["_id"]),
                )
            )
    return InvitesOut(room_code=room["room_code"], invites=entries)


async def rotate_invites(db: AsyncDatabase, room: dict[str, Any]) -> dict[str, Any]:
    return await db[Collection.AUCTION_ROOMS].find_one_and_update(
        {"_id": room["_id"]},
        {"$inc": {"access.invite_version": 1}, "$set": {"updated_at": utc_now()}},
        return_document=True,
    )


async def _transition(
    db: AsyncDatabase,
    room: dict[str, Any],
    new_status: AuctionStatus,
    event_type: AuctionEventType | str,
    actor_id: ObjectId | None,
    extra_set: dict[str, Any] | None = None,
) -> dict[str, Any]:
    version = room["auction_state"]["version"]
    updated = await db[Collection.AUCTION_ROOMS].find_one_and_update(
        {"_id": room["_id"], "auction_state.version": version},
        {
            "$set": {
                "auction_state.status": new_status.value,
                "updated_at": utc_now(),
                **(extra_set or {}),
            },
            "$inc": {"auction_state.version": 1},
        },
        return_document=True,
    )
    if not updated:
        raise ConflictError(
            "The room changed while you were working; refresh and retry"
        )
    event = await record_event(db, room["_id"], event_type, actor_id, {})
    await publish_events(db, [event])
    return updated


async def open_room(
    db: AsyncDatabase, room: dict[str, Any], actor_id: ObjectId
) -> dict[str, Any]:
    require_status(room, (AuctionStatus.DRAFT,), "open the lobby")
    counts = await room_counts(db, room["_id"])
    if counts.teams < 2:
        raise BusinessRuleError("Add at least two teams before opening the room")
    if counts.players < 1:
        raise BusinessRuleError("Add players before opening the room")
    return await _transition(db, room, AuctionStatus.WAITING, ROOM_UPDATED, actor_id)


async def cancel_room(
    db: AsyncDatabase, room: dict[str, Any], actor_id: ObjectId
) -> dict[str, Any]:
    if room_status(room) in CLOSED_STATUSES:
        raise BusinessRuleError("This room is already closed")
    current = room["auction_state"].get("current_player_id")
    if current:
        await db[Collection.ROOM_PLAYERS].update_one(
            {"_id": current}, {"$set": {"status": RoomPlayerStatus.PENDING.value}}
        )
    return await _transition(
        db,
        room,
        AuctionStatus.CANCELLED,
        ROOM_UPDATED,
        actor_id,
        {
            "auction_state.current_player_id": None,
            "auction_state.current_bid": None,
            "auction_state.current_bid_team_id": None,
            "auction_state.current_bid_participant_id": None,
            "auction_state.timer_deadline_at": None,
            "auction_state.timer_started_at": None,
        },
    )


async def reload(db: AsyncDatabase, room_id: ObjectId) -> dict[str, Any]:
    return await get_room(db, room_id)
