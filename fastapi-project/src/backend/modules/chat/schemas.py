from datetime import datetime

from pydantic import BaseModel

from backend.core.ids import ObjectIdStr


class ReplyPreview(BaseModel):
    id: ObjectIdStr
    author_name: str
    text: str


class ChatMessageOut(BaseModel):
    id: ObjectIdStr
    author_id: ObjectIdStr
    author_name: str
    # "admin", or the participant's role (auctioneer / team_manager / spectator)
    author_role: str
    team_id: ObjectIdStr | None = None
    text: str
    reply_to: ReplyPreview | None = None
    # emoji -> ids of everyone who reacted with it
    reactions: dict[str, list[str]] = {}
    created_at: datetime
