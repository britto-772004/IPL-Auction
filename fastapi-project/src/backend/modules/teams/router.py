from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, status

from backend.core.ids import parse_object_id
from backend.core.pagination import Page, PageParams, SortOrder, page_params
from backend.modules.auth.dependencies import CurrentAdmin, Db
from backend.modules.teams import service
from backend.modules.teams.schemas import TeamCreate, TeamOut, TeamUpdate

router = APIRouter(prefix="/teams", tags=["Teams"])


@router.post("", response_model=TeamOut, status_code=status.HTTP_201_CREATED)
async def create_team(body: TeamCreate, _: CurrentAdmin, db: Db) -> TeamOut:
    return TeamOut.model_validate(await service.create_team(db, body))


@router.get("", response_model=Page[TeamOut])
async def list_teams(
    _: CurrentAdmin,
    db: Db,
    page: Annotated[PageParams, Depends(page_params)],
    q: Annotated[str | None, Query(max_length=60)] = None,
    is_active: bool | None = None,
    sort: Literal["name", "short_name", "created_at"] = "name",
    order: SortOrder = "asc",
) -> Page[TeamOut]:
    items, total = await service.list_teams(db, page, q, is_active, sort, order)
    return Page(
        items=[TeamOut.model_validate(item) for item in items],
        total=total,
        page=page.page,
        page_size=page.page_size,
    )


@router.get("/{team_id}", response_model=TeamOut)
async def get_team(team_id: str, _: CurrentAdmin, db: Db) -> TeamOut:
    team = await service.get_team(db, parse_object_id(team_id, "Team"))
    return TeamOut.model_validate(team)


@router.patch("/{team_id}", response_model=TeamOut)
async def update_team(
    team_id: str, body: TeamUpdate, _: CurrentAdmin, db: Db
) -> TeamOut:
    team = await service.update_team(db, parse_object_id(team_id, "Team"), body)
    return TeamOut.model_validate(team)


@router.delete("/{team_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_team(team_id: str, _: CurrentAdmin, db: Db) -> None:
    await service.delete_team(db, parse_object_id(team_id, "Team"))
