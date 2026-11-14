from typing import Annotated

from fastapi import APIRouter, Depends, Query, status

from backend.core.constants import AuctionStatus, RoomPlayerStatus
from backend.core.ids import parse_object_id, parse_object_ids
from backend.core.pagination import Page, PageParams, page_params
from backend.modules.auction.queries import get_room, list_room_players
from backend.modules.auction_rooms import service
from backend.modules.auction_rooms.schemas import (
    AddedCount,
    AddPlayersRequest,
    AddTeamsRequest,
    InvitesOut,
    PlayerOrderRequest,
    RoomCreate,
    RoomOut,
    RoomPlayerOut,
    RoomTeamOut,
    RoomTeamUpdate,
    RoomUpdate,
)
from backend.modules.auction_rooms.serializers import (
    load_room_team,
    load_room_teams,
    room_out,
    room_player_out,
)
from backend.modules.auth.dependencies import CurrentAdmin, Db
from backend.modules.participants.dependencies import Actor

router = APIRouter(prefix="/auction-rooms", tags=["Auction rooms"])


async def _room(db: Db, room_id: str) -> dict:
    return await get_room(db, parse_object_id(room_id, "Auction room"))


async def _room_out(db: Db, room: dict) -> RoomOut:
    return room_out(room, await service.room_counts(db, room["_id"]))


@router.post("", response_model=RoomOut, status_code=status.HTTP_201_CREATED)
async def create_room(body: RoomCreate, admin: CurrentAdmin, db: Db) -> RoomOut:
    room = await service.create_room(db, admin, body)
    return await _room_out(db, room)


@router.get("", response_model=Page[RoomOut])
async def list_rooms(
    _: CurrentAdmin,
    db: Db,
    page: Annotated[PageParams, Depends(page_params)],
    status_filter: Annotated[AuctionStatus | None, Query(alias="status")] = None,
    q: Annotated[str | None, Query(max_length=80)] = None,
) -> Page[RoomOut]:
    rows, total = await service.list_rooms(db, page, status_filter, q)
    return Page(
        items=[room_out(room, counts) for room, counts in rows],
        total=total,
        page=page.page,
        page_size=page.page_size,
    )


@router.get("/{room_id}", response_model=RoomOut)
async def get_room_detail(room_id: str, _: CurrentAdmin, db: Db) -> RoomOut:
    return await _room_out(db, await _room(db, room_id))


@router.patch("/{room_id}", response_model=RoomOut)
async def update_room(
    room_id: str, body: RoomUpdate, admin: CurrentAdmin, db: Db
) -> RoomOut:
    room = await service.update_room(db, await _room(db, room_id), body, admin["_id"])
    return await _room_out(db, room)


@router.delete("/{room_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_room(room_id: str, _: CurrentAdmin, db: Db) -> None:
    await service.delete_room(db, await _room(db, room_id))


@router.get("/{room_id}/teams", response_model=list[RoomTeamOut])
async def list_room_teams(actor: Actor, db: Db) -> list[RoomTeamOut]:
    return await load_room_teams(db, actor.room)


@router.post("/{room_id}/teams", response_model=AddedCount)
async def add_teams(
    room_id: str, body: AddTeamsRequest, admin: CurrentAdmin, db: Db
) -> AddedCount:
    added = await service.add_teams(
        db,
        await _room(db, room_id),
        parse_object_ids(body.team_ids, "Team"),
        admin["_id"],
    )
    return AddedCount(added=added)


@router.patch("/{room_id}/teams/{team_id}", response_model=RoomTeamOut)
async def update_room_team(
    room_id: str, team_id: str, body: RoomTeamUpdate, admin: CurrentAdmin, db: Db
) -> RoomTeamOut:
    room = await _room(db, room_id)
    room_team = await service.update_room_team(
        db, room, parse_object_id(team_id, "Team"), body.logo_override, admin["_id"]
    )
    return await load_room_team(db, room, room_team)


@router.delete("/{room_id}/teams/{team_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_team(room_id: str, team_id: str, admin: CurrentAdmin, db: Db) -> None:
    await service.remove_team(
        db, await _room(db, room_id), parse_object_id(team_id, "Team"), admin["_id"]
    )


@router.get("/{room_id}/players", response_model=list[RoomPlayerOut])
async def list_players(
    actor: Actor,
    db: Db,
    status_filter: Annotated[
        list[RoomPlayerStatus] | None, Query(alias="status")
    ] = None,
) -> list[RoomPlayerOut]:
    players = await list_room_players(db, actor.room["_id"], status_filter)
    return [room_player_out(player) for player in players]


@router.post("/{room_id}/players", response_model=AddedCount)
async def add_players(
    room_id: str, body: AddPlayersRequest, admin: CurrentAdmin, db: Db
) -> AddedCount:
    added = await service.add_players(
        db,
        await _room(db, room_id),
        parse_object_ids(body.player_ids, "Player"),
        body.all_active,
        admin["_id"],
    )
    return AddedCount(added=added)


@router.put("/{room_id}/players/order", status_code=status.HTTP_204_NO_CONTENT)
async def set_player_order(
    room_id: str, body: PlayerOrderRequest, admin: CurrentAdmin, db: Db
) -> None:
    await service.set_player_order(
        db,
        await _room(db, room_id),
        parse_object_ids(body.room_player_ids, "Player"),
        admin["_id"],
    )


@router.delete(
    "/{room_id}/players/{room_player_id}", status_code=status.HTTP_204_NO_CONTENT
)
async def remove_player(
    room_id: str, room_player_id: str, admin: CurrentAdmin, db: Db
) -> None:
    await service.remove_room_player(
        db,
        await _room(db, room_id),
        parse_object_id(room_player_id, "Player"),
        admin["_id"],
    )


@router.get("/{room_id}/invites", response_model=InvitesOut)
async def get_invites(room_id: str, _: CurrentAdmin, db: Db) -> InvitesOut:
    return await service.get_invites(db, await _room(db, room_id))


@router.post("/{room_id}/invites/rotate", response_model=InvitesOut)
async def rotate_invites(room_id: str, _: CurrentAdmin, db: Db) -> InvitesOut:
    room = await service.rotate_invites(db, await _room(db, room_id))
    return await service.get_invites(db, room)


@router.post("/{room_id}/open", response_model=RoomOut)
async def open_room(room_id: str, admin: CurrentAdmin, db: Db) -> RoomOut:
    room = await service.open_room(db, await _room(db, room_id), admin["_id"])
    return await _room_out(db, room)


@router.post("/{room_id}/cancel", response_model=RoomOut)
async def cancel_room(room_id: str, admin: CurrentAdmin, db: Db) -> RoomOut:
    room = await service.cancel_room(db, await _room(db, room_id), admin["_id"])
    return await _room_out(db, room)
