from dataclasses import dataclass
from typing import Annotated, Any

from bson import ObjectId
from fastapi import Depends, Request
from pymongo.asynchronous.database import AsyncDatabase

from backend.core.constants import Collection, ParticipantRole
from backend.core.exceptions import ForbiddenError, UnauthorizedError
from backend.core.ids import parse_object_id
from backend.core.security import hash_token
from backend.modules.auction.queries import get_room
from backend.modules.auth.dependencies import Db, extract_bearer_token
from backend.modules.auth.service import get_user_from_token

PARTICIPANT_HEADER = "X-Participant-Token"


@dataclass
class RoomActor:
    room: dict[str, Any]
    admin: dict[str, Any] | None = None
    participant: dict[str, Any] | None = None

    @property
    def is_admin(self) -> bool:
        return self.admin is not None

    @property
    def actor_id(self) -> ObjectId | None:
        if self.admin:
            return self.admin["_id"]
        return self.participant["_id"] if self.participant else None

    @property
    def participant_id(self) -> ObjectId | None:
        return self.participant["_id"] if self.participant else None

    @property
    def role(self) -> ParticipantRole | None:
        return ParticipantRole(self.participant["role"]) if self.participant else None

    @property
    def is_approved(self) -> bool:
        return bool(self.participant and self.participant["is_approved"])

    @property
    def can_control(self) -> bool:
        return self.is_admin or (
            self.role == ParticipantRole.AUCTIONEER and self.is_approved
        )

    @property
    def bidding_team_id(self) -> ObjectId | None:
        if (
            self.participant
            and self.role == ParticipantRole.TEAM_MANAGER
            and self.is_approved
        ):
            return self.participant.get("team_id")
        return None

    def require_control(self) -> None:
        if not self.can_control:
            raise ForbiddenError("Only the auctioneer or an admin can do this")

    def require_admin(self) -> None:
        if not self.is_admin:
            raise ForbiddenError("Only an admin can do this")

    def can_manage_team(self, team_id: ObjectId) -> bool:
        return self.is_admin or self.bidding_team_id == team_id


async def resolve_actor(
    db: AsyncDatabase,
    room: dict[str, Any],
    access_token: str | None,
    participant_token: str | None,
) -> RoomActor:
    if access_token:
        admin = await get_user_from_token(db, access_token, "access")
        return RoomActor(room=room, admin=admin)
    if participant_token:
        participant = await db[Collection.ROOM_PARTICIPANTS].find_one(
            {
                "session_token_hash": hash_token(participant_token),
                "room_id": room["_id"],
            }
        )
        if participant:
            return RoomActor(room=room, participant=participant)
        raise UnauthorizedError("Your room session is no longer valid. Join again.")
    raise UnauthorizedError("Join the room to continue")


async def get_room_actor(room_id: str, request: Request, db: Db) -> RoomActor:
    room = await get_room(db, parse_object_id(room_id, "Auction room"))
    return await resolve_actor(
        db,
        room,
        extract_bearer_token(request),
        request.headers.get(PARTICIPANT_HEADER),
    )


Actor = Annotated[RoomActor, Depends(get_room_actor)]
