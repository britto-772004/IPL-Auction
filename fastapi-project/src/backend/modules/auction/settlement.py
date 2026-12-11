import logging
from typing import Any

from bson import ObjectId
from pymongo.asynchronous.client_session import AsyncClientSession
from pymongo.asynchronous.database import AsyncDatabase

from backend.core.constants import (
    AuctionEventType,
    AuctionStatus,
    Collection,
    RoomPlayerStatus,
)
from backend.core.exceptions import ConflictError
from backend.core.time import utc_now
from backend.core.transactions import run_in_transaction
from backend.modules.auction.common import (
    CLEARED_PLAYER_FIELDS,
    state_payload,
    update_auction_state,
)
from backend.modules.auction.events import TIMER_EXTENDED, record_event
from backend.modules.auction.queries import get_room
from backend.modules.auction.timer import (
    AUTO_ADVANCE_SECONDS,
    RECOVERY_GRACE_MS,
    deadline_after,
    remaining_ms,
)
from backend.modules.auction_rooms.serializers import load_room_team, room_player_out

logger = logging.getLogger(__name__)


async def _sell(
    db: AsyncDatabase,
    session: AsyncClientSession,
    room: dict[str, Any],
    room_player: dict[str, Any],
    team_id: ObjectId,
    price: int,
) -> tuple[dict[str, Any], dict[str, Any]]:
    now = utc_now()
    snapshot = room_player["player_snapshot"]
    nationality = "foreign_players" if snapshot["is_overseas"] else "indian_players"
    room_team = await db[Collection.ROOM_TEAMS].find_one_and_update(
        {
            "room_id": room["_id"],
            "team_id": team_id,
            "purse.remaining_amount": {"$gte": price},
        },
        {
            "$inc": {
                "purse.remaining_amount": -price,
                "purse.spent_amount": price,
                "squad.total_players": 1,
                f"squad.{nationality}": 1,
                f"category_counts.{snapshot['category']}": 1,
            },
            "$set": {"updated_at": now},
        },
        return_document=True,
        session=session,
    )
    if not room_team:
        raise ConflictError("Winning team can no longer afford this player")

    sold_player = await db[Collection.ROOM_PLAYERS].find_one_and_update(
        {"_id": room_player["_id"], "status": RoomPlayerStatus.CURRENT.value},
        {
            "$set": {
                "status": RoomPlayerStatus.SOLD.value,
                "sale": {"team_id": team_id, "sold_price": price, "sold_at": now},
                "updated_at": now,
            }
        },
        return_document=True,
        session=session,
    )
    if not sold_player:
        raise ConflictError("Player is no longer up for auction")
    return sold_player, room_team


async def settle_current_player(
    db: AsyncDatabase,
    room_id: ObjectId,
    *,
    force: bool = False,
    actor_id: ObjectId | None = None,
) -> list[dict[str, Any]]:
    """Close bidding on the current player: sell to the top bidder or mark unsold.

    Without ``force`` this only settles once the persisted deadline has passed, so
    it is safe to call repeatedly from the timer loop on any instance.
    """

    async def apply(session: AsyncClientSession) -> list[dict[str, Any]]:
        room = await get_room(db, room_id, session)
        state = room["auction_state"]
        current_id = state.get("current_player_id")
        if state["status"] != AuctionStatus.LIVE or not current_id:
            return []
        now = utc_now()
        deadline = state.get("timer_deadline_at")
        if not force and (deadline is None or deadline > now):
            return []

        room_player = await db[Collection.ROOM_PLAYERS].find_one(
            {"_id": current_id}, session=session
        )
        if not room_player:
            return []

        team_id = state.get("current_bid_team_id")
        price = state.get("current_bid")
        if team_id and price:
            sold_player, room_team = await _sell(
                db, session, room, room_player, team_id, price
            )
            updated = await update_auction_state(
                db,
                session,
                room,
                {
                    **CLEARED_PLAYER_FIELDS,
                    "next_player_at": deadline_after(now, AUTO_ADVANCE_SECONDS),
                    "last_result": {
                        "room_player_id": current_id,
                        "outcome": "sold",
                        "team_id": team_id,
                        "price": price,
                    },
                },
            )
            team_out = await load_room_team(db, updated, room_team, session)
            event = await record_event(
                db,
                room_id,
                AuctionEventType.PLAYER_SOLD,
                actor_id,
                {
                    "room_player": room_player_out(sold_player).model_dump(mode="json"),
                    "team": team_out.model_dump(mode="json"),
                    "sold_price": price,
                    "auction_state": state_payload(updated),
                },
                session=session,
            )
            return [event]

        unsold_player = await db[Collection.ROOM_PLAYERS].find_one_and_update(
            {"_id": current_id},
            {"$set": {"status": RoomPlayerStatus.UNSOLD.value, "updated_at": now}},
            return_document=True,
            session=session,
        )
        updated = await update_auction_state(
            db,
            session,
            room,
            {
                **CLEARED_PLAYER_FIELDS,
                "next_player_at": deadline_after(now, AUTO_ADVANCE_SECONDS),
                "last_result": {"room_player_id": current_id, "outcome": "unsold"},
            },
        )
        event = await record_event(
            db,
            room_id,
            AuctionEventType.PLAYER_UNSOLD,
            actor_id,
            {
                "room_player": room_player_out(unsold_player).model_dump(mode="json"),
                "auction_state": state_payload(updated),
            },
            session=session,
        )
        return [event]

    return await run_in_transaction(db, apply)


async def extend_stale_deadlines(db: AsyncDatabase) -> list[dict[str, Any]]:
    """After a restart, give live players a fresh countdown instead of settling
    them on a deadline that expired while nobody could bid."""
    now = utc_now()
    rooms = (
        await db[Collection.AUCTION_ROOMS]
        .find(
            {
                "auction_state.status": AuctionStatus.LIVE.value,
                "auction_state.current_player_id": {"$ne": None},
            }
        )
        .to_list()
    )

    events: list[dict[str, Any]] = []
    for room in rooms:
        deadline = room["auction_state"].get("timer_deadline_at")
        if deadline and remaining_ms(deadline, now) > RECOVERY_GRACE_MS:
            continue

        async def apply(
            session: AsyncClientSession, room_id: ObjectId = room["_id"]
        ) -> list[dict[str, Any]]:
            fresh = await get_room(db, room_id, session)
            if fresh["auction_state"]["status"] != AuctionStatus.LIVE or not fresh[
                "auction_state"
            ].get("current_player_id"):
                return []
            start = utc_now()
            updated = await update_auction_state(
                db,
                session,
                fresh,
                {
                    "timer_started_at": start,
                    "timer_deadline_at": deadline_after(
                        start, fresh["settings"]["bidding_timer_seconds"]
                    ),
                },
            )
            event = await record_event(
                db,
                room_id,
                TIMER_EXTENDED,
                None,
                {"reason": "server_restart", "auction_state": state_payload(updated)},
                session=session,
            )
            return [event]

        try:
            events.extend(await run_in_transaction(db, apply))
        except Exception:
            logger.exception("Could not recover auction room %s", room["_id"])
    return events
