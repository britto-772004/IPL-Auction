import logging
from collections.abc import Iterable
from datetime import timedelta
from typing import Any

from bson import ObjectId
from pymongo.asynchronous.database import AsyncDatabase

from backend.core.constants import AuctionEventType, Collection
from backend.core.time import utc_now
from backend.modules.auction.queries import leaderboard
from backend.modules.auction.state import build_full_state
from backend.websocket.manager import manager

logger = logging.getLogger(__name__)


class ServerEvent:
    AUCTION_STATE = "auction_state"
    PLAYER_ANNOUNCED = "player_announced"
    BID_ACCEPTED = "bid_accepted"
    BID_REJECTED = "bid_rejected"
    TIMER_UPDATED = "timer_updated"
    PLAYER_SOLD = "player_sold"
    PLAYER_UNSOLD = "player_unsold"
    TEAM_UPDATED = "team_updated"
    CHAT_MESSAGE = "chat_message"
    CHAT_REACTION = "chat_reaction"
    LEADERBOARD_UPDATED = "leaderboard_updated"
    AUCTION_PAUSED = "auction_paused"
    AUCTION_RESUMED = "auction_resumed"
    AUCTION_COMPLETED = "auction_completed"
    PARTICIPANT_UPDATED = "participant_updated"
    ERROR = "error"
    PONG = "pong"


def envelope(
    message_type: str,
    data: dict[str, Any],
    event_id: str | None = None,
    version: int | None = None,
) -> dict[str, Any]:
    return {
        "type": message_type,
        "event_id": event_id,
        "version": version,
        "server_time": utc_now(),
        "data": data,
    }


def _timer_data(state: dict[str, Any]) -> dict[str, Any]:
    return {
        "current_player_id": state.get("current_player_id"),
        "timer_started_at": state.get("timer_started_at"),
        "timer_deadline_at": state.get("timer_deadline_at"),
        "paused_remaining_ms": state.get("paused_remaining_ms"),
    }


async def _full_state_message(
    db: AsyncDatabase, room_id: ObjectId, event_id: str
) -> dict[str, Any] | None:
    room = await db[Collection.AUCTION_ROOMS].find_one({"_id": room_id})
    if not room:
        return None
    state = await build_full_state(db, room)
    return envelope(
        ServerEvent.AUCTION_STATE,
        state.model_dump(mode="json", exclude={"me", "is_admin"}),
        event_id,
        room["auction_state"]["version"],
    )


async def build_messages(
    db: AsyncDatabase, event: dict[str, Any]
) -> list[dict[str, Any]]:
    event_type = event["event_type"]
    data = event["data"]
    event_id = str(event["_id"])
    state = data.get("auction_state") or {}
    version = state.get("version")

    def message(message_type: str, payload: dict[str, Any]) -> dict[str, Any]:
        return envelope(message_type, payload, event_id, version)

    match event_type:
        case AuctionEventType.PLAYER_SELECTED:
            return [message(ServerEvent.PLAYER_ANNOUNCED, data)]
        case AuctionEventType.BID_PLACED:
            return [
                message(ServerEvent.BID_ACCEPTED, data),
                message(ServerEvent.TIMER_UPDATED, _timer_data(state)),
            ]
        case AuctionEventType.PLAYER_SOLD:
            board = await leaderboard(db, event["room_id"])
            return [
                message(ServerEvent.PLAYER_SOLD, data),
                message(ServerEvent.TEAM_UPDATED, {"team": data["team"]}),
                message(
                    ServerEvent.LEADERBOARD_UPDATED,
                    {"leaderboard": [entry.model_dump(mode="json") for entry in board]},
                ),
            ]
        case AuctionEventType.PLAYER_UNSOLD:
            return [message(ServerEvent.PLAYER_UNSOLD, data)]
        case AuctionEventType.AUCTION_PAUSED:
            return [message(ServerEvent.AUCTION_PAUSED, data)]
        case AuctionEventType.AUCTION_RESUMED:
            return [
                message(ServerEvent.AUCTION_RESUMED, data),
                message(ServerEvent.TIMER_UPDATED, _timer_data(state)),
            ]
        case AuctionEventType.AUCTION_COMPLETED:
            return [message(ServerEvent.AUCTION_COMPLETED, data)]
        case "timer_extended":
            return [message(ServerEvent.TIMER_UPDATED, _timer_data(state))]
        case AuctionEventType.PARTICIPANT_JOINED | "participant_updated":
            return [message(ServerEvent.PARTICIPANT_UPDATED, data)]
        case (
            AuctionEventType.AUCTION_STARTED
            | AuctionEventType.PLAYER_WITHDRAWN
            | "room_updated"
        ):
            full = await _full_state_message(db, event["room_id"], event_id)
            return [full] if full else []
        case _:
            return []


async def publish_events(db: AsyncDatabase, events: Iterable[dict[str, Any]]) -> None:
    published_ids = []
    for event in events:
        try:
            for message in await build_messages(db, event):
                await manager.broadcast(str(event["room_id"]), message)
            published_ids.append(event["_id"])
        except Exception:
            logger.exception("Failed to publish auction event %s", event.get("_id"))
    if published_ids:
        await db[Collection.AUCTION_EVENTS].update_many(
            {"_id": {"$in": published_ids}}, {"$set": {"published_at": utc_now()}}
        )


async def publish_pending_events(db: AsyncDatabase, older_than_seconds: float) -> int:
    cutoff = utc_now() - timedelta(seconds=older_than_seconds)
    events = await (
        db[Collection.AUCTION_EVENTS]
        .find({"published_at": None, "created_at": {"$lte": cutoff}})
        .sort("created_at", 1)
        .limit(200)
        .to_list()
    )
    if events:
        await publish_events(db, events)
    return len(events)
