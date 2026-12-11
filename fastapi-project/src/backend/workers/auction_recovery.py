import asyncio
import contextlib
import logging

from pymongo.asynchronous.database import AsyncDatabase

from backend.core.constants import AuctionStatus, Collection
from backend.core.time import utc_now
from backend.modules.auction.service import bring_up_next_player
from backend.modules.auction.settlement import (
    extend_stale_deadlines,
    settle_current_player,
)
from backend.websocket.events import publish_events, publish_pending_events

logger = logging.getLogger(__name__)

TIMER_POLL_SECONDS = 0.25
OUTBOX_POLL_SECONDS = 2.0
OUTBOX_MIN_AGE_SECONDS = 2.0


async def settle_expired_rooms(db: AsyncDatabase) -> None:
    rooms = (
        await db[Collection.AUCTION_ROOMS]
        .find(
            {
                "auction_state.status": AuctionStatus.LIVE.value,
                "auction_state.current_player_id": {"$ne": None},
                "auction_state.timer_deadline_at": {"$lte": utc_now()},
            },
            {"_id": 1},
        )
        .to_list()
    )
    for room in rooms:
        try:
            events = await settle_current_player(db, room["_id"])
            await publish_events(db, events)
        except Exception:
            logger.exception("Settlement failed for room %s", room["_id"])


async def advance_ready_rooms(db: AsyncDatabase) -> None:
    """Bring up the next player in rooms whose post-result pause has elapsed."""
    rooms = (
        await db[Collection.AUCTION_ROOMS]
        .find(
            {
                "auction_state.status": AuctionStatus.LIVE.value,
                "auction_state.current_player_id": None,
                "auction_state.next_player_at": {"$ne": None, "$lte": utc_now()},
            },
            {"_id": 1},
        )
        .to_list()
    )
    for room in rooms:
        try:
            events = await bring_up_next_player(db, room["_id"], None, automatic=True)
            await publish_events(db, events)
        except Exception:
            logger.exception("Auto-advance failed for room %s", room["_id"])


async def _timer_loop(db: AsyncDatabase) -> None:
    while True:
        try:
            await settle_expired_rooms(db)
            await advance_ready_rooms(db)
        except Exception:
            logger.exception("Auction timer loop error")
        await asyncio.sleep(TIMER_POLL_SECONDS)


async def _outbox_loop(db: AsyncDatabase) -> None:
    while True:
        await asyncio.sleep(OUTBOX_POLL_SECONDS)
        try:
            await publish_pending_events(db, OUTBOX_MIN_AGE_SECONDS)
        except Exception:
            logger.exception("Outbox publisher error")


class AuctionWorkers:
    def __init__(self, db: AsyncDatabase) -> None:
        self._db = db
        self._tasks: list[asyncio.Task[None]] = []

    async def start(self) -> None:
        events = await extend_stale_deadlines(self._db)
        if events:
            logger.info("Recovered %d live auction(s) after restart", len(events))
            await publish_events(self._db, events)
        self._tasks = [
            asyncio.create_task(_timer_loop(self._db), name="auction-timer"),
            asyncio.create_task(_outbox_loop(self._db), name="auction-outbox"),
        ]

    async def stop(self) -> None:
        for task in self._tasks:
            task.cancel()
        for task in self._tasks:
            with contextlib.suppress(asyncio.CancelledError):
                await task
        self._tasks = []
