from fastapi import APIRouter, Query

from backend.core.ids import parse_object_id
from backend.modules.auth.dependencies import Db
from backend.modules.chat import service
from backend.modules.chat.schemas import ChatMessageOut
from backend.modules.participants.dependencies import Actor

router = APIRouter(prefix="/auction-rooms", tags=["Chat"])


@router.get("/{room_id}/chat", response_model=list[ChatMessageOut])
async def chat_history(
    actor: Actor,
    db: Db,
    limit: int = Query(service.HISTORY_LIMIT, ge=1, le=200),
    before: str | None = None,
) -> list[ChatMessageOut]:
    return await service.list_messages(
        db,
        actor.room["_id"],
        limit,
        parse_object_id(before, "Message") if before else None,
    )
