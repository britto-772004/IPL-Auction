from fastapi import APIRouter

from backend.core.constants import LineupStatus
from backend.core.ids import parse_object_id
from backend.modules.auth.dependencies import Db
from backend.modules.lineups import service
from backend.modules.lineups.schemas import LineupOut, LineupUpdate
from backend.modules.participants.dependencies import Actor
from backend.modules.squads.service import SquadOut, get_squad

router = APIRouter(prefix="/auction-rooms", tags=["Squads & lineups"])


@router.get("/{room_id}/teams/{team_id}/squad", response_model=SquadOut)
async def squad(team_id: str, actor: Actor, db: Db) -> SquadOut:
    return await get_squad(db, actor.room, parse_object_id(team_id, "Team"))


@router.get("/{room_id}/teams/{team_id}/lineup", response_model=LineupOut)
async def get_lineup(team_id: str, actor: Actor, db: Db) -> LineupOut:
    return await service.get_lineup(db, actor.room, parse_object_id(team_id, "Team"))


@router.put("/{room_id}/teams/{team_id}/lineup", response_model=LineupOut)
async def save_lineup(
    team_id: str, body: LineupUpdate, actor: Actor, db: Db
) -> LineupOut:
    return await service.save_draft(db, actor, parse_object_id(team_id, "Team"), body)


@router.post("/{room_id}/teams/{team_id}/lineup/submit", response_model=LineupOut)
async def submit_lineup(
    team_id: str, body: LineupUpdate, actor: Actor, db: Db
) -> LineupOut:
    return await service.submit(db, actor, parse_object_id(team_id, "Team"), body)


@router.post("/{room_id}/teams/{team_id}/lineup/lock", response_model=LineupOut)
async def lock_lineup(team_id: str, actor: Actor, db: Db) -> LineupOut:
    return await service.set_status(
        db, actor, parse_object_id(team_id, "Team"), LineupStatus.LOCKED
    )


@router.post("/{room_id}/teams/{team_id}/lineup/reopen", response_model=LineupOut)
async def reopen_lineup(team_id: str, actor: Actor, db: Db) -> LineupOut:
    return await service.set_status(
        db, actor, parse_object_id(team_id, "Team"), LineupStatus.DRAFT
    )
