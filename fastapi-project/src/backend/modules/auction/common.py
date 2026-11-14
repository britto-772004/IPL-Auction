from typing import Any

from pymongo import ReturnDocument
from pymongo.asynchronous.client_session import AsyncClientSession
from pymongo.asynchronous.database import AsyncDatabase

from backend.core.constants import Collection
from backend.core.exceptions import ConflictError
from backend.core.time import utc_now
from backend.modules.auction_rooms.serializers import auction_state_out


async def update_auction_state(
    db: AsyncDatabase,
    session: AsyncClientSession,
    room: dict[str, Any],
    fields: dict[str, Any],
    extra_conditions: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Apply a versioned auction_state update; fails if anyone changed it first."""
    updated = await db[Collection.AUCTION_ROOMS].find_one_and_update(
        {
            "_id": room["_id"],
            "auction_state.version": room["auction_state"]["version"],
            **(extra_conditions or {}),
        },
        {
            "$set": {
                **{f"auction_state.{key}": value for key, value in fields.items()},
                "updated_at": utc_now(),
            },
            "$inc": {"auction_state.version": 1},
        },
        return_document=ReturnDocument.AFTER,
        session=session,
    )
    if not updated:
        raise ConflictError("The auction moved on; refresh and try again")
    return updated


def state_payload(room: dict[str, Any]) -> dict[str, Any]:
    return auction_state_out(room).model_dump(mode="json")


CLEARED_PLAYER_FIELDS: dict[str, Any] = {
    "current_player_id": None,
    "current_bid": None,
    "current_bid_team_id": None,
    "current_bid_participant_id": None,
    "bid_count": 0,
    "timer_started_at": None,
    "timer_deadline_at": None,
    "paused_remaining_ms": None,
}
