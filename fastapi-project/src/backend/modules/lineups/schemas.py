from datetime import datetime

from pydantic import BaseModel, Field, field_validator

from backend.core.constants import LineupStatus


class LineupUpdate(BaseModel):
    playing_xi: list[str] = Field(default_factory=list, max_length=11)
    impact_player_id: str | None = None

    @field_validator("playing_xi")
    @classmethod
    def _distinct(cls, value: list[str]) -> list[str]:
        if len(set(value)) != len(value):
            raise ValueError("A player can only be picked once in the playing XI")
        return value


class LineupOut(BaseModel):
    room_team_id: str
    team_id: str
    playing_xi: list[str]
    impact_player_id: str | None
    status: LineupStatus
    submitted_by: str | None = None
    submitted_at: datetime | None = None
    updated_at: datetime | None = None
