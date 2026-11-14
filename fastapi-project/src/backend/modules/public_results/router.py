from fastapi import APIRouter

from backend.modules.auction.queries import leaderboard
from backend.modules.auction.schemas import LeaderboardEntry
from backend.modules.auth.dependencies import Db
from backend.modules.public_results import service
from backend.modules.public_results.service import (
    PublicSummary,
    PublicTeam,
    PublicTeamDetail,
)

router = APIRouter(prefix="/public/auction-rooms", tags=["Public results"])


@router.get("/{room_id}", response_model=PublicSummary)
async def summary(room_id: str, db: Db) -> PublicSummary:
    return await service.summary(db, await service.completed_room(db, room_id))


@router.get("/{room_id}/teams", response_model=list[PublicTeam])
async def teams(room_id: str, db: Db) -> list[PublicTeam]:
    return await service.teams(db, await service.completed_room(db, room_id))


@router.get("/{room_id}/teams/{team_id}", response_model=PublicTeamDetail)
async def team_detail(room_id: str, team_id: str, db: Db) -> PublicTeamDetail:
    room = await service.completed_room(db, room_id)
    return await service.team_detail(db, room, team_id)


@router.get("/{room_id}/leaderboard", response_model=list[LeaderboardEntry])
async def get_leaderboard(room_id: str, db: Db) -> list[LeaderboardEntry]:
    room = await service.completed_room(db, room_id)
    return await leaderboard(db, room["_id"])
