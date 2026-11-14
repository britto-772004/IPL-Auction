import asyncio
import logging
from collections import defaultdict, deque
from dataclasses import dataclass, field
from typing import Any

from fastapi import WebSocket
from fastapi.encoders import jsonable_encoder

logger = logging.getLogger(__name__)


@dataclass(eq=False)
class Connection:
    websocket: WebSocket
    room_id: str
    participant_id: str | None
    is_admin: bool
    recent_request_ids: deque[str] = field(default_factory=lambda: deque(maxlen=200))
    send_lock: asyncio.Lock = field(default_factory=asyncio.Lock)

    def seen_request(self, request_id: str | None) -> bool:
        if not request_id:
            return False
        if request_id in self.recent_request_ids:
            return True
        self.recent_request_ids.append(request_id)
        return False


class ConnectionManager:
    def __init__(self) -> None:
        self._rooms: dict[str, set[Connection]] = defaultdict(set)

    def add(self, connection: Connection) -> None:
        self._rooms[connection.room_id].add(connection)

    def remove(self, connection: Connection) -> None:
        connections = self._rooms.get(connection.room_id)
        if connections is None:
            return
        connections.discard(connection)
        if not connections:
            self._rooms.pop(connection.room_id, None)

    def participant_connected(self, room_id: str, participant_id: str) -> bool:
        return any(
            connection.participant_id == participant_id
            for connection in self._rooms.get(room_id, ())
        )

    async def send(self, connection: Connection, message: dict[str, Any]) -> bool:
        try:
            async with connection.send_lock:
                await connection.websocket.send_json(jsonable_encoder(message))
            return True
        except Exception:
            logger.debug("Dropping websocket connection after send failure")
            self.remove(connection)
            return False

    async def broadcast(self, room_id: str, message: dict[str, Any]) -> None:
        connections = list(self._rooms.get(room_id, ()))
        if not connections:
            return
        encoded = jsonable_encoder(message)
        await asyncio.gather(
            *(self.send(connection, encoded) for connection in connections)
        )

    async def close_participant(
        self, room_id: str, participant_id: str, code: int = 4403
    ) -> None:
        for connection in list(self._rooms.get(room_id, ())):
            if connection.participant_id == participant_id:
                self.remove(connection)
                try:
                    await connection.websocket.close(code=code)
                except Exception:
                    logger.debug("Websocket already closed")

    async def close_room(self, room_id: str, code: int = 4410) -> None:
        for connection in list(self._rooms.get(room_id, ())):
            self.remove(connection)
            try:
                await connection.websocket.close(code=code)
            except Exception:
                logger.debug("Websocket already closed")


manager = ConnectionManager()
