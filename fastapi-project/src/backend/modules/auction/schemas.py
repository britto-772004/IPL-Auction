from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from backend.core.constants import AuctionStatus, PlayerCategory, PlayerOrderMode
from backend.core.ids import ObjectIdStr
from backend.modules.auction_rooms.schemas import (
    AuctionStateOut,
    RoomPlayerOut,
    RoomSettings,
    RoomTeamOut,
)
from backend.modules.participants.schemas import ParticipantOut


class BidRequest(BaseModel):
    amount: int = Field(gt=0)
    room_player_id: str | None = None
    request_id: str | None = Field(default=None, max_length=64)


class BidOut(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: ObjectIdStr = Field(validation_alias="_id")
    room_player_id: ObjectIdStr
    player_id: ObjectIdStr
    team_id: ObjectIdStr
    participant_id: ObjectIdStr | None
    bid_amount: int
    bid_sequence: int
    created_at: datetime


class LeaderboardEntry(BaseModel):
    rank: int
    room_player_id: str
    player_name: str
    category: PlayerCategory
    country: str
    is_overseas: bool
    profile_image: str | None
    team_id: str
    team_name: str
    team_short_name: str
    sold_price: int


class PlayerStatusCounts(BaseModel):
    total: int = 0
    pending: int = 0
    current: int = 0
    sold: int = 0
    unsold: int = 0
    withdrawn: int = 0


class RoomSummary(BaseModel):
    id: str
    room_name: str
    room_code: str
    status: AuctionStatus
    is_private: bool
    settings: RoomSettings
    player_order_mode: PlayerOrderMode


class FullState(BaseModel):
    room: RoomSummary
    auction_state: AuctionStateOut
    current_player: RoomPlayerOut | None
    current_bids: list[BidOut]
    teams: list[RoomTeamOut]
    player_counts: PlayerStatusCounts
    me: ParticipantOut | None = None
    is_admin: bool = False
    server_time: datetime


class EventOut(BaseModel):
    id: str
    event_type: str
    actor_id: str | None
    data: dict[str, Any]
    created_at: datetime
