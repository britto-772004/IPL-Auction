from fastapi import Request
from pymongo import ASCENDING, DESCENDING, AsyncMongoClient, IndexModel
from pymongo.asynchronous.database import AsyncDatabase

from backend.core.config import settings
from backend.core.constants import Collection

INDEXES: dict[Collection, list[IndexModel]] = {
    Collection.USERS: [
        IndexModel([("username", ASCENDING)], unique=True),
        IndexModel(
            [("email", ASCENDING)],
            unique=True,
            partialFilterExpression={"email": {"$type": "string"}},
        ),
    ],
    Collection.PASSWORD_RESETS: [
        IndexModel([("token_hash", ASCENDING)], unique=True),
        IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)]),
        # Mongo removes expired reset tokens on its own.
        IndexModel([("expires_at", ASCENDING)], expireAfterSeconds=0),
    ],
    Collection.TEAMS: [
        IndexModel([("name", ASCENDING)], unique=True),
        IndexModel([("short_name", ASCENDING)], unique=True),
        IndexModel([("is_active", ASCENDING)]),
    ],
    Collection.PLAYERS: [
        IndexModel([("full_name", ASCENDING)]),
        IndexModel([("category", ASCENDING)]),
        IndexModel([("country", ASCENDING)]),
        IndexModel([("is_active", ASCENDING)]),
    ],
    Collection.AUCTION_ROOMS: [
        IndexModel([("room_code", ASCENDING)], unique=True),
        IndexModel([("created_by", ASCENDING)]),
        IndexModel([("auction_state.status", ASCENDING)]),
    ],
    Collection.ROOM_PARTICIPANTS: [
        IndexModel([("session_token_hash", ASCENDING)], unique=True),
        IndexModel([("room_id", ASCENDING), ("role", ASCENDING)]),
        IndexModel([("room_id", ASCENDING), ("team_id", ASCENDING)]),
    ],
    Collection.ROOM_TEAMS: [
        IndexModel([("room_id", ASCENDING), ("team_id", ASCENDING)], unique=True),
    ],
    Collection.ROOM_PLAYERS: [
        IndexModel([("room_id", ASCENDING), ("player_id", ASCENDING)], unique=True),
        IndexModel([("room_id", ASCENDING), ("auction_order", ASCENDING)]),
        IndexModel([("room_id", ASCENDING), ("status", ASCENDING)]),
        IndexModel([("room_id", ASCENDING), ("sale.sold_price", DESCENDING)]),
    ],
    Collection.BIDS: [
        IndexModel(
            [
                ("room_id", ASCENDING),
                ("room_player_id", ASCENDING),
                ("bid_sequence", ASCENDING),
            ],
            unique=True,
        ),
        IndexModel([("room_id", ASCENDING), ("created_at", DESCENDING)]),
    ],
    Collection.AUCTION_EVENTS: [
        IndexModel([("room_id", ASCENDING), ("created_at", DESCENDING)]),
        IndexModel([("published_at", ASCENDING), ("created_at", ASCENDING)]),
    ],
    Collection.CHAT_MESSAGES: [
        IndexModel([("room_id", ASCENDING), ("_id", DESCENDING)]),
    ],
    Collection.TEAM_LINEUPS: [
        IndexModel([("room_id", ASCENDING), ("room_team_id", ASCENDING)], unique=True),
    ],
}


def get_db_client() -> AsyncMongoClient:
    return AsyncMongoClient(settings.mongodb_url, tz_aware=True)


async def ensure_indexes(db: AsyncDatabase) -> None:
    for collection, indexes in INDEXES.items():
        await db[collection].create_indexes(indexes)


def get_db(request: Request) -> AsyncDatabase:
    return request.app.state.db
