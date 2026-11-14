from dataclasses import dataclass
from typing import Any

from bson import ObjectId

from backend.core.constants import ParticipantRole
from backend.core.security import sign_value, signatures_match

_AUCTIONEER = "a"
_TEAM = "t"


@dataclass(frozen=True)
class Invite:
    role: ParticipantRole
    team_id: ObjectId | None


def _signature(room: dict[str, Any], kind: str, team_id: str) -> str:
    version = room["access"].get("invite_version", 0)
    return sign_value(f"invite:{room['_id']}:{kind}:{team_id}:{version}")


def auctioneer_invite(room: dict[str, Any]) -> str:
    return f"{_AUCTIONEER}.{_signature(room, _AUCTIONEER, '')}"


def team_invite(room: dict[str, Any], team_id: ObjectId) -> str:
    return f"{_TEAM}.{team_id}.{_signature(room, _TEAM, str(team_id))}"


def parse_invite(room: dict[str, Any], token: str) -> Invite | None:
    parts = token.split(".")
    if len(parts) == 2 and parts[0] == _AUCTIONEER:
        if signatures_match(_signature(room, _AUCTIONEER, ""), parts[1]):
            return Invite(role=ParticipantRole.AUCTIONEER, team_id=None)
        return None
    if len(parts) == 3 and parts[0] == _TEAM and ObjectId.is_valid(parts[1]):
        if signatures_match(_signature(room, _TEAM, parts[1]), parts[2]):
            return Invite(role=ParticipantRole.TEAM_MANAGER, team_id=ObjectId(parts[1]))
    return None
