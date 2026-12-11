from typing import Any

from bson import ObjectId
from pymongo import ASCENDING
from pymongo.asynchronous.client_session import AsyncClientSession
from pymongo.asynchronous.database import AsyncDatabase

from backend.core.constants import (
    AuctionEventType,
    AuctionStatus,
    Collection,
    RoomPlayerStatus,
)
from backend.core.exceptions import BusinessRuleError, NotFoundError
from backend.core.time import utc_now
from backend.core.transactions import run_in_transaction
from backend.modules.auction.common import (
    CLEARED_PLAYER_FIELDS,
    state_payload,
    update_auction_state,
)
from backend.modules.auction.events import ROOM_UPDATED, record_event
from backend.modules.auction.queries import get_room
from backend.modules.auction.timer import (
    AUTO_START_SECONDS,
    MIN_RESUME_MS,
    deadline_after,
    deadline_after_ms,
    remaining_ms,
)
from backend.modules.auction_rooms.serializers import room_player_out
from backend.modules.auction_rooms.service import finalize_player_order
from backend.modules.participants.dependencies import RoomActor


def _status(room: dict[str, Any]) -> AuctionStatus:
    return AuctionStatus(room["auction_state"]["status"])


async def start_auction(db: AsyncDatabase, actor: RoomActor) -> list[dict[str, Any]]:
    actor.require_control()

    async def apply(session: AsyncClientSession) -> list[dict[str, Any]]:
        room = await get_room(db, actor.room["_id"], session)
        if _status(room) not in (AuctionStatus.DRAFT, AuctionStatus.WAITING):
            raise BusinessRuleError("The auction has already started or ended")
        teams = await db[Collection.ROOM_TEAMS].count_documents(
            {"room_id": room["_id"]}, session=session
        )
        if teams < 2:
            raise BusinessRuleError("Add at least two teams before starting")
        pending = await db[Collection.ROOM_PLAYERS].count_documents(
            {"room_id": room["_id"], "status": RoomPlayerStatus.PENDING.value},
            session=session,
        )
        if not pending:
            raise BusinessRuleError("Add players before starting")

        await finalize_player_order(db, room, session)
        updated = await update_auction_state(
            db,
            session,
            room,
            {
                "status": AuctionStatus.LIVE.value,
                "next_player_at": deadline_after(utc_now(), AUTO_START_SECONDS),
            },
        )
        await db[Collection.AUCTION_ROOMS].update_one(
            {"_id": room["_id"]}, {"$set": {"started_at": utc_now()}}, session=session
        )
        event = await record_event(
            db,
            room["_id"],
            AuctionEventType.AUCTION_STARTED,
            actor.actor_id,
            {"auction_state": state_payload(updated)},
            session=session,
        )
        return [event]

    return await run_in_transaction(db, apply)


async def next_player(db: AsyncDatabase, actor: RoomActor) -> list[dict[str, Any]]:
    actor.require_control()
    return await bring_up_next_player(db, actor.room["_id"], actor.actor_id)


async def bring_up_next_player(
    db: AsyncDatabase,
    room_id: ObjectId,
    actor_id: ObjectId | None,
    *,
    automatic: bool = False,
) -> list[dict[str, Any]]:
    """Put the next pending player up for bidding.

    The auction timer loop calls this with ``automatic=True`` once the pause after
    a result has elapsed; controllers can also call it to skip the wait.
    """

    async def apply(session: AsyncClientSession) -> list[dict[str, Any]]:
        room = await get_room(db, room_id, session)
        if _status(room) != AuctionStatus.LIVE:
            if automatic:
                return []
            raise BusinessRuleError("The auction must be live to bring up a player")
        if room["auction_state"].get("current_player_id"):
            if automatic:
                return []
            raise BusinessRuleError("Finish bidding on the current player first")

        candidate = await db[Collection.ROOM_PLAYERS].find_one(
            {"room_id": room["_id"], "status": RoomPlayerStatus.PENDING.value},
            sort=[("auction_order", ASCENDING)],
            session=session,
        )
        if not candidate:
            if automatic:
                # Queue empty: stop scheduling; the controller can requeue or complete.
                await update_auction_state(db, session, room, {"next_player_at": None})
                return []
            raise BusinessRuleError(
                "No players left. Requeue unsold players or complete the auction."
            )

        now = utc_now()
        room_player = await db[Collection.ROOM_PLAYERS].find_one_and_update(
            {"_id": candidate["_id"], "status": RoomPlayerStatus.PENDING.value},
            {"$set": {"status": RoomPlayerStatus.CURRENT.value, "updated_at": now}},
            return_document=True,
            session=session,
        )
        updated = await update_auction_state(
            db,
            session,
            room,
            {
                **CLEARED_PLAYER_FIELDS,
                "current_player_id": candidate["_id"],
                "timer_started_at": now,
                "timer_deadline_at": deadline_after(
                    now, room["settings"]["bidding_timer_seconds"]
                ),
                "next_player_at": None,
                "last_result": None,
            },
            {"auction_state.current_player_id": None},
        )
        event = await record_event(
            db,
            room["_id"],
            AuctionEventType.PLAYER_SELECTED,
            actor_id,
            {
                "room_player": room_player_out(room_player).model_dump(mode="json"),
                "auction_state": state_payload(updated),
            },
            session=session,
        )
        return [event]

    return await run_in_transaction(db, apply)


async def pause_auction(db: AsyncDatabase, actor: RoomActor) -> list[dict[str, Any]]:
    actor.require_control()

    async def apply(session: AsyncClientSession) -> list[dict[str, Any]]:
        room = await get_room(db, actor.room["_id"], session)
        if _status(room) != AuctionStatus.LIVE:
            raise BusinessRuleError("Only a live auction can be paused")
        state = room["auction_state"]
        fields: dict[str, Any] = {"status": AuctionStatus.PAUSED.value}
        if state.get("current_player_id"):
            fields["paused_remaining_ms"] = remaining_ms(
                state.get("timer_deadline_at"), utc_now()
            )
            fields["timer_deadline_at"] = None
        updated = await update_auction_state(db, session, room, fields)
        event = await record_event(
            db,
            room["_id"],
            AuctionEventType.AUCTION_PAUSED,
            actor.actor_id,
            {"auction_state": state_payload(updated)},
            session=session,
        )
        return [event]

    return await run_in_transaction(db, apply)


async def resume_auction(db: AsyncDatabase, actor: RoomActor) -> list[dict[str, Any]]:
    actor.require_control()

    async def apply(session: AsyncClientSession) -> list[dict[str, Any]]:
        room = await get_room(db, actor.room["_id"], session)
        if _status(room) != AuctionStatus.PAUSED:
            raise BusinessRuleError("Only a paused auction can be resumed")
        state = room["auction_state"]
        fields: dict[str, Any] = {"status": AuctionStatus.LIVE.value}
        if not state.get("current_player_id"):
            fields["next_player_at"] = deadline_after(utc_now(), AUTO_START_SECONDS)
        if state.get("current_player_id"):
            now = utc_now()
            remaining = max(state.get("paused_remaining_ms") or 0, MIN_RESUME_MS)
            fields.update(
                timer_started_at=now,
                timer_deadline_at=deadline_after_ms(now, remaining),
                paused_remaining_ms=None,
            )
        updated = await update_auction_state(db, session, room, fields)
        event = await record_event(
            db,
            room["_id"],
            AuctionEventType.AUCTION_RESUMED,
            actor.actor_id,
            {"auction_state": state_payload(updated)},
            session=session,
        )
        return [event]

    return await run_in_transaction(db, apply)


async def complete_auction(db: AsyncDatabase, actor: RoomActor) -> list[dict[str, Any]]:
    actor.require_control()

    async def apply(session: AsyncClientSession) -> list[dict[str, Any]]:
        room = await get_room(db, actor.room["_id"], session)
        if _status(room) not in (AuctionStatus.LIVE, AuctionStatus.PAUSED):
            raise BusinessRuleError("Only a live or paused auction can be completed")
        if room["auction_state"].get("current_player_id"):
            raise BusinessRuleError("Settle the current player before completing")

        now = utc_now()
        result = await db[Collection.ROOM_PLAYERS].update_many(
            {"room_id": room["_id"], "status": RoomPlayerStatus.PENDING.value},
            {"$set": {"status": RoomPlayerStatus.UNSOLD.value, "updated_at": now}},
            session=session,
        )
        updated = await update_auction_state(
            db, session, room, {"status": AuctionStatus.COMPLETED.value}
        )
        await db[Collection.AUCTION_ROOMS].update_one(
            {"_id": room["_id"]}, {"$set": {"completed_at": now}}, session=session
        )
        event = await record_event(
            db,
            room["_id"],
            AuctionEventType.AUCTION_COMPLETED,
            actor.actor_id,
            {
                "never_auctioned": result.modified_count,
                "auction_state": state_payload(updated),
            },
            session=session,
        )
        return [event]

    return await run_in_transaction(db, apply)


async def withdraw_player(
    db: AsyncDatabase, actor: RoomActor, room_player_id: ObjectId
) -> list[dict[str, Any]]:
    actor.require_control()

    async def apply(session: AsyncClientSession) -> list[dict[str, Any]]:
        room = await get_room(db, actor.room["_id"], session)
        if _status(room) in (AuctionStatus.COMPLETED, AuctionStatus.CANCELLED):
            raise BusinessRuleError("The auction has ended")
        room_player = await db[Collection.ROOM_PLAYERS].find_one(
            {"_id": room_player_id, "room_id": room["_id"]}, session=session
        )
        if not room_player:
            raise NotFoundError("Player not found in this room")
        status = RoomPlayerStatus(room_player["status"])
        if status not in (RoomPlayerStatus.PENDING, RoomPlayerStatus.CURRENT):
            raise BusinessRuleError("Only pending or current players can be withdrawn")

        await db[Collection.ROOM_PLAYERS].update_one(
            {"_id": room_player_id},
            {
                "$set": {
                    "status": RoomPlayerStatus.WITHDRAWN.value,
                    "updated_at": utc_now(),
                }
            },
            session=session,
        )
        if status == RoomPlayerStatus.CURRENT:
            updated = await update_auction_state(
                db,
                session,
                room,
                {
                    **CLEARED_PLAYER_FIELDS,
                    "next_player_at": deadline_after(utc_now(), AUTO_START_SECONDS),
                    "last_result": None,
                },
            )
        else:
            updated = await update_auction_state(db, session, room, {})
        event = await record_event(
            db,
            room["_id"],
            AuctionEventType.PLAYER_WITHDRAWN,
            actor.actor_id,
            {
                "room_player_id": str(room_player_id),
                "player_name": room_player["player_snapshot"]["full_name"],
                "auction_state": state_payload(updated),
            },
            session=session,
        )
        return [event]

    return await run_in_transaction(db, apply)


async def requeue_unsold(db: AsyncDatabase, actor: RoomActor) -> list[dict[str, Any]]:
    actor.require_control()

    async def apply(session: AsyncClientSession) -> list[dict[str, Any]]:
        room = await get_room(db, actor.room["_id"], session)
        if _status(room) not in (AuctionStatus.LIVE, AuctionStatus.PAUSED):
            raise BusinessRuleError(
                "Unsold players can only be requeued during the auction"
            )
        if room["auction_state"].get("current_player_id"):
            raise BusinessRuleError("Finish bidding on the current player first")

        unsold = (
            await db[Collection.ROOM_PLAYERS]
            .find(
                {"room_id": room["_id"], "status": RoomPlayerStatus.UNSOLD.value},
                session=session,
            )
            .sort("auction_order", ASCENDING)
            .to_list()
        )
        if not unsold:
            raise BusinessRuleError("There are no unsold players to requeue")

        last = await db[Collection.ROOM_PLAYERS].find_one(
            {"room_id": room["_id"]},
            sort=[("auction_order", -1)],
            session=session,
        )
        start = (last["auction_order"] if last else 0) + 1
        now = utc_now()
        for index, room_player in enumerate(unsold):
            await db[Collection.ROOM_PLAYERS].update_one(
                {"_id": room_player["_id"]},
                {
                    "$set": {
                        "status": RoomPlayerStatus.PENDING.value,
                        "auction_order": start + index,
                        "updated_at": now,
                    }
                },
                session=session,
            )
        updated = await update_auction_state(db, session, room, {})
        event = await record_event(
            db,
            room["_id"],
            ROOM_UPDATED,
            actor.actor_id,
            {"requeued": len(unsold), "auction_state": state_payload(updated)},
            session=session,
        )
        return [event]

    return await run_in_transaction(db, apply)
