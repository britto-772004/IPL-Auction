from typing import Any

from bson import ObjectId
from pymongo import ReturnDocument
from pymongo.asynchronous.database import AsyncDatabase

from backend.core.constants import Collection
from backend.core.exceptions import BusinessRuleError, NotFoundError
from backend.core.rate_limit import FailureRateLimiter
from backend.core.time import utc_now
from backend.modules.chat.schemas import ChatMessageOut, ReplyPreview
from backend.modules.participants.dependencies import RoomActor

MAX_TEXT_LENGTH = 500
REPLY_PREVIEW_LENGTH = 120
HISTORY_LIMIT = 100
ALLOWED_REACTIONS = ("👍", "👏", "🔥", "😂", "😮", "😢", "❤️", "🎉")

_send_limiter = FailureRateLimiter(
    8, 10, "You're sending messages too quickly. Slow down a little."
)
_react_limiter = FailureRateLimiter(30, 10, "Too many reactions. Slow down a little.")


def _author(actor: RoomActor) -> dict[str, Any]:
    if actor.admin:
        return {
            "author_id": actor.admin["_id"],
            "author_name": "Admin",
            "author_role": "admin",
            "team_id": None,
        }
    participant = actor.participant or {}
    return {
        "author_id": participant["_id"],
        "author_name": participant["display_name"],
        "author_role": str(participant["role"]),
        "team_id": participant.get("team_id"),
    }


def message_out(doc: dict[str, Any]) -> ChatMessageOut:
    reactions = {
        emoji: [str(author) for author in authors]
        for emoji, authors in (doc.get("reactions") or {}).items()
        if authors
    }
    reply = doc.get("reply_to")
    return ChatMessageOut(
        id=str(doc["_id"]),
        author_id=str(doc["author_id"]),
        author_name=doc["author_name"],
        author_role=doc["author_role"],
        team_id=str(doc["team_id"]) if doc.get("team_id") else None,
        text=doc["text"],
        reply_to=ReplyPreview(
            id=str(reply["id"]), author_name=reply["author_name"], text=reply["text"]
        )
        if reply
        else None,
        reactions=reactions,
        created_at=doc["created_at"],
    )


def _object_id(value: Any, label: str) -> ObjectId:
    if isinstance(value, str) and ObjectId.is_valid(value):
        return ObjectId(value)
    raise NotFoundError(f"{label} not found")


async def send_message(
    db: AsyncDatabase, actor: RoomActor, text: Any, reply_to_id: Any
) -> ChatMessageOut:
    if not isinstance(text, str) or not text.strip():
        raise BusinessRuleError("Write a message first")
    text = text.strip()
    if len(text) > MAX_TEXT_LENGTH:
        raise BusinessRuleError(f"Messages can be up to {MAX_TEXT_LENGTH} characters")

    author = _author(actor)
    key = f"{actor.room['_id']}:{author['author_id']}"
    _send_limiter.check(key)
    _send_limiter.record_failure(key)

    reply = None
    if reply_to_id:
        original = await db[Collection.CHAT_MESSAGES].find_one(
            {
                "_id": _object_id(reply_to_id, "The message you're replying to"),
                "room_id": actor.room["_id"],
            }
        )
        if not original:
            raise NotFoundError("The message you're replying to no longer exists")
        reply = {
            "id": original["_id"],
            "author_name": original["author_name"],
            "text": original["text"][:REPLY_PREVIEW_LENGTH],
        }

    doc = {
        "room_id": actor.room["_id"],
        **author,
        "text": text,
        "reply_to": reply,
        "reactions": {},
        "created_at": utc_now(),
    }
    result = await db[Collection.CHAT_MESSAGES].insert_one(doc)
    doc["_id"] = result.inserted_id
    return message_out(doc)


async def toggle_reaction(
    db: AsyncDatabase, actor: RoomActor, message_id: Any, emoji: Any
) -> ChatMessageOut:
    if emoji not in ALLOWED_REACTIONS:
        raise BusinessRuleError("That reaction isn't available")
    author_id = _author(actor)["author_id"]
    _react_limiter.check(f"{actor.room['_id']}:{author_id}")
    _react_limiter.record_failure(f"{actor.room['_id']}:{author_id}")

    query = {
        "_id": _object_id(message_id, "Message"),
        "room_id": actor.room["_id"],
    }
    field = f"reactions.{emoji}"
    # Remove the reaction if this person already left it, otherwise add it.
    removed = await db[Collection.CHAT_MESSAGES].find_one_and_update(
        {**query, field: author_id},
        {"$pull": {field: author_id}},
        return_document=ReturnDocument.AFTER,
    )
    if removed:
        return message_out(removed)
    added = await db[Collection.CHAT_MESSAGES].find_one_and_update(
        query, {"$addToSet": {field: author_id}}, return_document=ReturnDocument.AFTER
    )
    if not added:
        raise NotFoundError("Message not found")
    return message_out(added)


async def list_messages(
    db: AsyncDatabase,
    room_id: ObjectId,
    limit: int = HISTORY_LIMIT,
    before: ObjectId | None = None,
) -> list[ChatMessageOut]:
    query: dict[str, Any] = {"room_id": room_id}
    if before:
        query["_id"] = {"$lt": before}
    docs = (
        await db[Collection.CHAT_MESSAGES]
        .find(query)
        .sort("_id", -1)
        .limit(max(1, min(limit, 200)))
        .to_list()
    )
    return [message_out(doc) for doc in reversed(docs)]
