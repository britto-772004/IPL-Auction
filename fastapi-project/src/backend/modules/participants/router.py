from fastapi import APIRouter, Request, status

from backend.core.ids import parse_object_id
from backend.modules.auction.queries import get_room
from backend.modules.auth.dependencies import CurrentAdmin, Db
from backend.modules.participants import service
from backend.modules.participants.dependencies import Actor
from backend.modules.participants.schemas import (
    JoinRequest,
    JoinResponse,
    ParticipantOut,
    ParticipantUpdate,
    RoomLookupOut,
)

router = APIRouter(prefix="/auction-rooms", tags=["Participants"])


@router.get("/lookup/{room_code}", response_model=RoomLookupOut)
async def lookup_room(
    room_code: str, db: Db, invite: str | None = None
) -> RoomLookupOut:
    return await service.lookup_room(db, room_code, invite)


@router.post(
    "/{room_id}/join", response_model=JoinResponse, status_code=status.HTTP_201_CREATED
)
async def join_room(
    room_id: str, body: JoinRequest, request: Request, db: Db
) -> JoinResponse:
    room = await get_room(db, parse_object_id(room_id, "Auction room"))
    client_ip = request.client.host if request.client else "unknown"
    participant, token = await service.join_room(db, room, body, client_ip)
    return JoinResponse(
        participant=ParticipantOut.model_validate(participant), session_token=token
    )


@router.get("/{room_id}/participants/me", response_model=ParticipantOut | None)
async def me(actor: Actor) -> ParticipantOut | None:
    if not actor.participant:
        return None
    return ParticipantOut.model_validate(actor.participant)


@router.post("/{room_id}/leave", status_code=status.HTTP_204_NO_CONTENT)
async def leave_room(actor: Actor, db: Db) -> None:
    if actor.participant:
        await service.remove_participant(
            db, actor.room, actor.participant["_id"], actor.participant["_id"]
        )


@router.get("/{room_id}/participants", response_model=list[ParticipantOut])
async def list_participants(actor: Actor, db: Db) -> list[ParticipantOut]:
    actor.require_control()
    participants = await service.list_participants(db, actor.room["_id"])
    return [ParticipantOut.model_validate(item) for item in participants]


@router.patch("/{room_id}/participants/{participant_id}", response_model=ParticipantOut)
async def update_participant(
    room_id: str,
    participant_id: str,
    body: ParticipantUpdate,
    admin: CurrentAdmin,
    db: Db,
) -> ParticipantOut:
    room = await get_room(db, parse_object_id(room_id, "Auction room"))
    updated = await service.update_participant(
        db, room, parse_object_id(participant_id, "Participant"), body, admin["_id"]
    )
    return ParticipantOut.model_validate(updated)


@router.delete(
    "/{room_id}/participants/{participant_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def remove_participant(
    room_id: str, participant_id: str, admin: CurrentAdmin, db: Db
) -> None:
    room = await get_room(db, parse_object_id(room_id, "Auction room"))
    await service.remove_participant(
        db, room, parse_object_id(participant_id, "Participant"), admin["_id"]
    )
