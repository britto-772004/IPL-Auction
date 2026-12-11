from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from backend.core.constants import (
    CRORE,
    LAKH,
    AuctionStatus,
    ParticipantRole,
    PlayerCategory,
    PlayerOrderMode,
    RoomPlayerStatus,
)
from backend.core.ids import ObjectIdStr
from backend.modules.players.schemas import Money, PlayerDate, PlayerStats
from backend.modules.teams.schemas import HomeGround

RoomName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=3, max_length=80)
]
RoomSecret = Annotated[str, StringConstraints(min_length=4, max_length=64)]


class RoomSettings(BaseModel):
    total_purse: Money = Field(default=120 * CRORE, ge=1 * CRORE, le=1000 * CRORE)
    minimum_players: int = Field(default=18, ge=1, le=50)
    maximum_players: int = Field(default=25, ge=1, le=50)
    maximum_foreign_players: int = Field(default=8, ge=0, le=50)
    bidding_timer_seconds: int = Field(default=10, ge=5, le=120)
    minimum_bid_increment: Money = Field(default=10 * LAKH, ge=1 * LAKH, le=10 * CRORE)

    @model_validator(mode="after")
    def _limits(self) -> "RoomSettings":
        if self.minimum_players > self.maximum_players:
            raise ValueError("Minimum players cannot exceed maximum players")
        if self.maximum_foreign_players > self.maximum_players:
            raise ValueError("Overseas limit cannot exceed maximum players")
        return self


class RoomCreate(BaseModel):
    room_name: RoomName
    is_private: bool = True
    room_secret: RoomSecret | None = None
    require_approval: bool = False
    settings: RoomSettings = Field(default_factory=RoomSettings)
    player_order_mode: PlayerOrderMode = PlayerOrderMode.SEQUENTIAL

    @model_validator(mode="after")
    def _secret(self) -> "RoomCreate":
        if self.is_private and not self.room_secret:
            raise ValueError("A room secret is required for private rooms")
        return self


class RoomUpdate(BaseModel):
    room_name: RoomName | None = None
    is_private: bool | None = None
    room_secret: RoomSecret | None = None
    require_approval: bool | None = None
    settings: RoomSettings | None = None
    player_order_mode: PlayerOrderMode | None = None


class AccessOut(BaseModel):
    is_private: bool
    require_approval: bool


class LastResult(BaseModel):
    room_player_id: ObjectIdStr
    outcome: Literal["sold", "unsold"]
    team_id: ObjectIdStr | None = None
    price: int | None = None


class AuctionStateOut(BaseModel):
    status: AuctionStatus
    current_player_id: ObjectIdStr | None = None
    current_bid: int | None = None
    current_bid_team_id: ObjectIdStr | None = None
    current_bid_participant_id: ObjectIdStr | None = None
    bid_count: int = 0
    timer_started_at: datetime | None = None
    timer_deadline_at: datetime | None = None
    paused_remaining_ms: int | None = None
    next_player_at: datetime | None = None
    last_result: LastResult | None = None
    version: int


class RoomCounts(BaseModel):
    teams: int = 0
    players: int = 0
    participants: int = 0


class RoomOut(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: ObjectIdStr = Field(validation_alias="_id")
    room_name: str
    room_code: str
    created_by: ObjectIdStr
    access: AccessOut
    settings: RoomSettings
    auction_state: AuctionStateOut
    player_order_mode: PlayerOrderMode
    counts: RoomCounts = Field(default_factory=RoomCounts)
    created_at: datetime
    updated_at: datetime


class Purse(BaseModel):
    initial_amount: int
    remaining_amount: int
    spent_amount: int


class SquadCounts(BaseModel):
    total_players: int = 0
    indian_players: int = 0
    foreign_players: int = 0


class CategoryCounts(BaseModel):
    batsman: int = 0
    wicket_keeper: int = 0
    all_rounder: int = 0
    bowler: int = 0


class Eligibility(BaseModel):
    is_eligible: bool
    issues: list[str]


class RoomTeamOut(BaseModel):
    id: ObjectIdStr
    team_id: ObjectIdStr
    name: str
    short_name: str
    logo_url: str | None
    home_ground: HomeGround
    primary_color: str
    secondary_color: str
    purse: Purse
    squad: SquadCounts
    category_counts: CategoryCounts
    status: str
    eligibility: Eligibility


class PlayerSnapshot(BaseModel):
    full_name: str
    short_name: str | None = None
    country: str
    is_overseas: bool
    category: PlayerCategory
    date_of_birth: PlayerDate | None = None
    batting_style: str | None = None
    bowling_style: str | None = None
    base_price: int
    stats: PlayerStats = Field(default_factory=PlayerStats)
    profile_image: str | None = None


class Sale(BaseModel):
    team_id: ObjectIdStr
    sold_price: int
    sold_at: datetime


class RoomPlayerOut(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: ObjectIdStr = Field(validation_alias="_id")
    player_id: ObjectIdStr
    player_snapshot: PlayerSnapshot
    auction_order: int
    status: RoomPlayerStatus
    sale: Sale | None = None


class AddTeamsRequest(BaseModel):
    team_ids: list[str] = Field(min_length=1, max_length=20)


class RoomTeamUpdate(BaseModel):
    logo_override: Annotated[str, StringConstraints(max_length=500)] | None = None


class AddPlayersRequest(BaseModel):
    player_ids: list[str] = Field(default_factory=list, max_length=1000)
    all_active: bool = False

    @model_validator(mode="after")
    def _source(self) -> "AddPlayersRequest":
        if not self.player_ids and not self.all_active:
            raise ValueError("Select players or choose to add all active players")
        return self


class PlayerOrderRequest(BaseModel):
    room_player_ids: list[str] = Field(min_length=1, max_length=1000)


class AddedCount(BaseModel):
    added: int


class InviteOut(BaseModel):
    team_id: ObjectIdStr | None
    team_name: str | None
    role: ParticipantRole
    token: str


class InvitesOut(BaseModel):
    room_code: str
    invites: list[InviteOut]
