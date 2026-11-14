from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from backend.core.constants import AuctionStatus, ParticipantRole
from backend.core.ids import ObjectIdStr

DisplayName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=2, max_length=40)
]


class ParticipantOut(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: ObjectIdStr = Field(validation_alias="_id")
    room_id: ObjectIdStr
    display_name: str
    role: ParticipantRole
    team_id: ObjectIdStr | None = None
    is_approved: bool
    is_connected: bool
    joined_at: datetime
    last_seen_at: datetime | None = None


class JoinRequest(BaseModel):
    display_name: DisplayName
    room_secret: str | None = Field(default=None, max_length=64)
    invite_token: str | None = Field(default=None, max_length=128)
    role: ParticipantRole = ParticipantRole.SPECTATOR
    team_id: str | None = None

    @model_validator(mode="after")
    def _team(self) -> "JoinRequest":
        if (
            not self.invite_token
            and self.role == ParticipantRole.TEAM_MANAGER
            and not self.team_id
        ):
            raise ValueError("Choose a team to join as team manager")
        return self


class JoinResponse(BaseModel):
    participant: ParticipantOut
    session_token: str


class ParticipantUpdate(BaseModel):
    display_name: DisplayName | None = None
    role: ParticipantRole | None = None
    team_id: str | None = None
    is_approved: bool | None = None


class LookupTeam(BaseModel):
    team_id: str
    name: str
    short_name: str
    logo_url: str | None
    primary_color: str


class RoomLookupOut(BaseModel):
    id: str
    room_name: str
    room_code: str
    status: AuctionStatus
    is_private: bool
    require_approval: bool
    teams: list[LookupTeam]
    invite_role: ParticipantRole | None = None
    invite_team_id: str | None = None
