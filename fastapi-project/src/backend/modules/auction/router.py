from collections.abc import Awaitable, Callable
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query
from pymongo import ASCENDING, DESCENDING
from pymongo.asynchronous.database import AsyncDatabase

from backend.core.constants import Collection, RoomPlayerStatus
from backend.core.ids import parse_object_id
from backend.core.pagination import Page, PageParams, page_params
from backend.modules.auction import bidding, service
from backend.modules.auction.queries import (
    get_room,
    leaderboard,
    list_bids,
    list_room_players,
)
from backend.modules.auction.schemas import (
    BidOut,
    BidRequest,
    EventOut,
    FullState,
    LeaderboardEntry,
)
from backend.modules.auction.settlement import settle_current_player
from backend.modules.auction.state import build_full_state
from backend.modules.auction_rooms.schemas import AuctionStateOut, RoomPlayerOut
from backend.modules.auction_rooms.serializers import auction_state_out, room_player_out
from backend.modules.auth.dependencies import Db
from backend.modules.participants.dependencies import Actor, RoomActor
from backend.websocket.events import publish_events

router = APIRouter(prefix="/auction-rooms", tags=["Auction"])


async def _state_for(db: AsyncDatabase, actor: RoomActor) -> FullState:
    room = await get_room(db, actor.room["_id"])
    return await build_full_state(db, room, actor.participant, actor.is_admin)


async def _run(
    db: AsyncDatabase,
    actor: RoomActor,
    action: Callable[[AsyncDatabase, RoomActor], Awaitable[list[dict[str, Any]]]],
) -> FullState:
    events = await action(db, actor)
    await publish_events(db, events)
    return await _state_for(db, actor)


@router.get("/{room_id}/state", response_model=FullState)
async def get_state(actor: Actor, db: Db) -> FullState:
    return await _state_for(db, actor)


@router.post("/{room_id}/start", response_model=FullState)
async def start(actor: Actor, db: Db) -> FullState:
    return await _run(db, actor, service.start_auction)


@router.post("/{room_id}/pause", response_model=FullState)
async def pause(actor: Actor, db: Db) -> FullState:
    return await _run(db, actor, service.pause_auction)


@router.post("/{room_id}/resume", response_model=FullState)
async def resume(actor: Actor, db: Db) -> FullState:
    return await _run(db, actor, service.resume_auction)


@router.post("/{room_id}/complete", response_model=FullState)
async def complete(actor: Actor, db: Db) -> FullState:
    return await _run(db, actor, service.complete_auction)


@router.post("/{room_id}/next-player", response_model=FullState)
async def next_player(actor: Actor, db: Db) -> FullState:
    return await _run(db, actor, service.next_player)


@router.post("/{room_id}/settle", response_model=FullState)
async def settle(actor: Actor, db: Db) -> FullState:
    actor.require_control()
    events = await settle_current_player(
        db, actor.room["_id"], force=True, actor_id=actor.actor_id
    )
    await publish_events(db, events)
    return await _state_for(db, actor)


@router.post("/{room_id}/bid", response_model=AuctionStateOut)
async def place_bid(body: BidRequest, actor: Actor, db: Db) -> AuctionStateOut:
    room_player_id = (
        parse_object_id(body.room_player_id, "Player") if body.room_player_id else None
    )
    events = await bidding.place_bid(
        db, actor, body.amount, room_player_id, body.request_id
    )
    await publish_events(db, events)
    return auction_state_out(await get_room(db, actor.room["_id"]))


@router.post("/{room_id}/players/{room_player_id}/withdraw", response_model=FullState)
async def withdraw(room_player_id: str, actor: Actor, db: Db) -> FullState:
    events = await service.withdraw_player(
        db, actor, parse_object_id(room_player_id, "Player")
    )
    await publish_events(db, events)
    return await _state_for(db, actor)


@router.post("/{room_id}/players/requeue-unsold", response_model=FullState)
async def requeue_unsold(actor: Actor, db: Db) -> FullState:
    return await _run(db, actor, service.requeue_unsold)


@router.get("/{room_id}/bids", response_model=Page[BidOut])
async def bids(
    actor: Actor,
    db: Db,
    page: Annotated[PageParams, Depends(page_params)],
    room_player_id: str | None = None,
    team_id: str | None = None,
) -> Page[BidOut]:
    items, total = await list_bids(
        db,
        actor.room["_id"],
        page.skip,
        page.page_size,
        parse_object_id(room_player_id, "Player") if room_player_id else None,
        parse_object_id(team_id, "Team") if team_id else None,
    )
    return Page(items=items, total=total, page=page.page, page_size=page.page_size)


@router.get("/{room_id}/sold", response_model=list[RoomPlayerOut])
async def sold(actor: Actor, db: Db) -> list[RoomPlayerOut]:
    players = await list_room_players(
        db,
        actor.room["_id"],
        [RoomPlayerStatus.SOLD],
        [("sale.sold_at", DESCENDING)],
    )
    return [room_player_out(player) for player in players]


@router.get("/{room_id}/unsold", response_model=list[RoomPlayerOut])
async def unsold(actor: Actor, db: Db) -> list[RoomPlayerOut]:
    players = await list_room_players(
        db, actor.room["_id"], [RoomPlayerStatus.UNSOLD], [("updated_at", DESCENDING)]
    )
    return [room_player_out(player) for player in players]


@router.get("/{room_id}/upcoming", response_model=list[RoomPlayerOut])
async def upcoming(
    actor: Actor, db: Db, limit: Annotated[int, Query(ge=1, le=1000)] = 50
) -> list[RoomPlayerOut]:
    players = await list_room_players(
        db,
        actor.room["_id"],
        [RoomPlayerStatus.PENDING],
        [("auction_order", ASCENDING)],
    )
    return [room_player_out(player) for player in players[:limit]]


@router.get("/{room_id}/leaderboard", response_model=list[LeaderboardEntry])
async def get_leaderboard(
    actor: Actor, db: Db, limit: Annotated[int | None, Query(ge=1, le=500)] = None
) -> list[LeaderboardEntry]:
    return await leaderboard(db, actor.room["_id"], limit)


@router.get("/{room_id}/events", response_model=list[EventOut])
async def events(
    actor: Actor, db: Db, limit: Annotated[int, Query(ge=1, le=200)] = 50
) -> list[EventOut]:
    docs = await (
        db[Collection.AUCTION_EVENTS]
        .find({"room_id": actor.room["_id"]})
        .sort("created_at", DESCENDING)
        .limit(limit)
        .to_list()
    )
    return [
        EventOut(
            id=str(doc["_id"]),
            event_type=doc["event_type"],
            actor_id=str(doc["actor_id"]) if doc.get("actor_id") else None,
            data={k: v for k, v in doc["data"].items() if k != "auction_state"},
            created_at=doc["created_at"],
        )
        for doc in docs
    ]
