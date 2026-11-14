from typing import Any

from bson import ObjectId
from pymongo.asynchronous.client_session import AsyncClientSession
from pymongo.asynchronous.database import AsyncDatabase

from backend.core.constants import AuctionEventType, Collection
from backend.core.time import utc_now

TIMER_EXTENDED = "timer_extended"
ROOM_UPDATED = "room_updated"
PARTICIPANT_UPDATED = "participant_updated"


async def record_event(
    db: AsyncDatabase,
    room_id: ObjectId,
    event_type: AuctionEventType | str,
    actor_id: ObjectId | None,
    data: dict[str, Any] | None = None,
    session: AsyncClientSession | None = None,
) -> dict[str, Any]:
    """Persist an audit event; unpublished events double as the broadcast outbox."""
    event = {
        "room_id": room_id,
        "event_type": str(event_type),
        "actor_id": actor_id,
        "data": data or {},
        "created_at": utc_now(),
        "published_at": None,
    }
    result = await db[Collection.AUCTION_EVENTS].insert_one(event, session=session)
    event["_id"] = result.inserted_id
    return event
