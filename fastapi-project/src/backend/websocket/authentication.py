from typing import Any

from bson import ObjectId
from pymongo.asynchronous.database import AsyncDatabase

from backend.core.constants import Collection
from backend.core.exceptions import NotFoundError, UnauthorizedError
from backend.modules.auction.queries import get_room
from backend.modules.participants.dependencies import RoomActor, resolve_actor


async def authenticate(
    db: AsyncDatabase, room_id: str, message: dict[str, Any]
) -> RoomActor:
    if not ObjectId.is_valid(room_id):
        raise NotFoundError("Auction room not found")
    room = await get_room(db, ObjectId(room_id))
    access_token = message.get("access_token")
    participant_token = message.get("participant_token")
    if not isinstance(access_token, str):
        access_token = None
    if not isinstance(participant_token, str):
        participant_token = None
    return await resolve_actor(db, room, access_token, participant_token)


async def refresh_actor(db: AsyncDatabase, actor: RoomActor) -> RoomActor:
    """Reload room and participant so permission changes apply immediately."""
    room = await get_room(db, actor.room["_id"])
    if actor.admin:
        return RoomActor(room=room, admin=actor.admin)
    participant = await db[Collection.ROOM_PARTICIPANTS].find_one(
        {"_id": actor.participant_id}
    )
    if not participant:
        raise UnauthorizedError("You have been removed from this room")
    return RoomActor(room=room, participant=participant)
