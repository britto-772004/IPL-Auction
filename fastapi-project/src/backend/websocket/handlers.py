import asyncio
import contextlib
import logging
from collections.abc import Awaitable, Callable
from typing import Any

from bson import ObjectId
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from fastapi.encoders import jsonable_encoder
from pymongo.asynchronous.database import AsyncDatabase

from backend.core.exceptions import AppError
from backend.modules.auction import bidding, service
from backend.modules.auction.settlement import settle_current_player
from backend.modules.auction.state import build_full_state
from backend.modules.chat import service as chat
from backend.modules.participants.dependencies import RoomActor
from backend.modules.participants.schemas import ParticipantOut
from backend.modules.participants.service import set_connection_state
from backend.websocket.authentication import authenticate, refresh_actor
from backend.websocket.events import ServerEvent, envelope, publish_events
from backend.websocket.manager import Connection, manager

logger = logging.getLogger(__name__)
router = APIRouter()

JOIN_TIMEOUT_SECONDS = 10
CLOSE_UNAUTHORIZED = 4401
CLOSE_BAD_REQUEST = 4400

ControlAction = Callable[[AsyncDatabase, RoomActor], Awaitable[list[dict[str, Any]]]]


async def _settle(db: AsyncDatabase, actor: RoomActor) -> list[dict[str, Any]]:
    actor.require_control()
    return await settle_current_player(
        db, actor.room["_id"], force=True, actor_id=actor.actor_id
    )


CONTROL_ACTIONS: dict[str, ControlAction] = {
    "auctioneer_start": service.start_auction,
    "auctioneer_next_player": service.next_player,
    "auctioneer_pause": service.pause_auction,
    "auctioneer_resume": service.resume_auction,
    "auctioneer_settle": _settle,
    "auctioneer_complete": service.complete_auction,
}


async def _send_state(
    db: AsyncDatabase, connection: Connection, actor: RoomActor
) -> None:
    state = await build_full_state(db, actor.room, actor.participant, actor.is_admin)
    await manager.send(
        connection,
        envelope(
            ServerEvent.AUCTION_STATE,
            state.model_dump(mode="json"),
            version=actor.room["auction_state"]["version"],
        ),
    )


async def _broadcast_presence(
    db: AsyncDatabase, room_id: str, participant_id: ObjectId, connected: bool
) -> None:
    participant = await set_connection_state(db, participant_id, connected)
    if participant:
        await manager.broadcast(
            room_id,
            envelope(
                ServerEvent.PARTICIPANT_UPDATED,
                {
                    "participant": ParticipantOut.model_validate(
                        participant
                    ).model_dump(mode="json")
                },
            ),
        )


async def _handle_message(
    db: AsyncDatabase,
    connection: Connection,
    actor: RoomActor,
    message: dict[str, Any],
) -> RoomActor:
    message_type = message.get("type")
    request_id = message.get("request_id")
    request_id = request_id if isinstance(request_id, str) else None

    if message_type == "ping":
        await manager.send(connection, envelope(ServerEvent.PONG, {}))
        return actor
    if message_type == "request_state":
        actor = await refresh_actor(db, actor)
        await _send_state(db, connection, actor)
        return actor
    if connection.seen_request(request_id):
        return actor

    if message_type == "place_bid":
        actor = await refresh_actor(db, actor)
        amount = message.get("amount")
        room_player_id = message.get("room_player_id")
        try:
            if not isinstance(amount, int) or isinstance(amount, bool) or amount <= 0:
                raise bidding.BidRejectedError("Enter a valid bid amount")
            expected = (
                ObjectId(room_player_id)
                if isinstance(room_player_id, str) and ObjectId.is_valid(room_player_id)
                else None
            )
            events = await bidding.place_bid(db, actor, amount, expected, request_id)
        except AppError as exc:
            await manager.send(
                connection,
                envelope(
                    ServerEvent.BID_REJECTED,
                    {"request_id": request_id, "reason": exc.message, "amount": amount},
                ),
            )
            return actor
        await publish_events(db, events)
        return actor

    if message_type in ("chat_send", "chat_react"):
        actor = await refresh_actor(db, actor)
        try:
            if message_type == "chat_send":
                sent = await chat.send_message(
                    db, actor, message.get("text"), message.get("reply_to_id")
                )
                event = ServerEvent.CHAT_MESSAGE
                payload = {"message": sent.model_dump(mode="json")}
            else:
                reacted = await chat.toggle_reaction(
                    db, actor, message.get("message_id"), message.get("emoji")
                )
                event = ServerEvent.CHAT_REACTION
                payload = {
                    "message_id": reacted.id,
                    "reactions": reacted.reactions,
                }
        except AppError as exc:
            await manager.send(
                connection,
                envelope(
                    ServerEvent.ERROR,
                    {
                        "request_id": request_id,
                        "code": exc.code,
                        "message": exc.message,
                    },
                ),
            )
            return actor
        await manager.broadcast(
            str(actor.room["_id"]),
            envelope(event, {**payload, "request_id": request_id}),
        )
        return actor

    action = CONTROL_ACTIONS.get(str(message_type))
    if action:
        actor = await refresh_actor(db, actor)
        try:
            events = await action(db, actor)
        except AppError as exc:
            await manager.send(
                connection,
                envelope(
                    ServerEvent.ERROR,
                    {
                        "request_id": request_id,
                        "code": exc.code,
                        "message": exc.message,
                    },
                ),
            )
            return actor
        await publish_events(db, events)
        return actor

    await manager.send(
        connection,
        envelope(
            ServerEvent.ERROR,
            {
                "request_id": request_id,
                "code": "unknown_event",
                "message": f"Unknown event type: {message_type}",
            },
        ),
    )
    return actor


@router.websocket("/ws/auction/{room_id}")
async def auction_socket(websocket: WebSocket, room_id: str) -> None:
    await websocket.accept()
    db: AsyncDatabase = websocket.app.state.db

    try:
        join = await asyncio.wait_for(websocket.receive_json(), JOIN_TIMEOUT_SECONDS)
    except (TimeoutError, WebSocketDisconnect, ValueError):
        await websocket.close(code=CLOSE_BAD_REQUEST)
        return
    if not isinstance(join, dict) or join.get("type") != "join_room":
        await websocket.close(code=CLOSE_BAD_REQUEST)
        return

    try:
        actor = await authenticate(db, room_id, join)
    except AppError as exc:
        await websocket.send_json(
            jsonable_encoder(
                envelope(ServerEvent.ERROR, {"code": exc.code, "message": exc.message})
            )
        )
        await websocket.close(code=CLOSE_UNAUTHORIZED)
        return

    participant_id = actor.participant_id
    connection = Connection(
        websocket=websocket,
        room_id=room_id,
        participant_id=str(participant_id) if participant_id else None,
        is_admin=actor.is_admin,
    )
    manager.add(connection)
    try:
        if participant_id:
            await _broadcast_presence(db, room_id, participant_id, True)
            actor = await refresh_actor(db, actor)
        await _send_state(db, connection, actor)

        while True:
            try:
                message = await websocket.receive_json()
            except ValueError:
                await manager.send(
                    connection,
                    envelope(
                        ServerEvent.ERROR,
                        {"code": "invalid_json", "message": "Messages must be JSON"},
                    ),
                )
                continue
            if not isinstance(message, dict):
                continue
            if message.get("type") == "leave_room":
                break
            try:
                actor = await _handle_message(db, connection, actor, message)
            except AppError as exc:
                await manager.send(
                    connection,
                    envelope(
                        ServerEvent.ERROR, {"code": exc.code, "message": exc.message}
                    ),
                )
                if exc.status_code == 401:
                    break
    except WebSocketDisconnect:
        pass
    except Exception:
        logger.exception("Websocket error in room %s", room_id)
    finally:
        manager.remove(connection)
        if participant_id and not manager.participant_connected(
            room_id, str(participant_id)
        ):
            try:
                await _broadcast_presence(db, room_id, participant_id, False)
            except Exception:
                logger.debug("Could not update presence for %s", participant_id)
        with contextlib.suppress(Exception):
            await websocket.close()
