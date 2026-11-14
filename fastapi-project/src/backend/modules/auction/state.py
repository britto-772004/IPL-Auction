from typing import Any

from pymongo.asynchronous.database import AsyncDatabase

from backend.core.constants import Collection
from backend.core.time import utc_now
from backend.modules.auction.queries import bids_for_player, player_status_counts
from backend.modules.auction.schemas import FullState, RoomSummary
from backend.modules.auction_rooms.serializers import (
    auction_state_out,
    load_room_teams,
    room_player_out,
)
from backend.modules.participants.schemas import ParticipantOut


def room_summary(room: dict[str, Any]) -> RoomSummary:
    return RoomSummary(
        id=str(room["_id"]),
        room_name=room["room_name"],
        room_code=room["room_code"],
        status=room["auction_state"]["status"],
        is_private=room["access"]["is_private"],
        settings=room["settings"],
        player_order_mode=room["player_order"]["mode"],
    )


async def build_full_state(
    db: AsyncDatabase,
    room: dict[str, Any],
    participant: dict[str, Any] | None = None,
    is_admin: bool = False,
) -> FullState:
    state = room["auction_state"]
    current_player = None
    current_bids = []
    if state.get("current_player_id"):
        doc = await db[Collection.ROOM_PLAYERS].find_one(
            {"_id": state["current_player_id"]}
        )
        if doc:
            current_player = room_player_out(doc)
            current_bids = await bids_for_player(db, room["_id"], doc["_id"])

    return FullState(
        room=room_summary(room),
        auction_state=auction_state_out(room),
        current_player=current_player,
        current_bids=current_bids,
        teams=await load_room_teams(db, room),
        player_counts=await player_status_counts(db, room["_id"]),
        me=ParticipantOut.model_validate(participant) if participant else None,
        is_admin=is_admin,
        server_time=utc_now(),
    )
