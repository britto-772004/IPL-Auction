from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, status

from backend.core.constants import PlayerCategory
from backend.core.ids import parse_object_id
from backend.core.pagination import Page, PageParams, SortOrder, page_params
from backend.modules.auth.dependencies import CurrentAdmin, Db
from backend.modules.players import service
from backend.modules.players.schemas import (
    MAX_BASE_PRICE,
    MIN_BASE_PRICE,
    BattingStyle,
    PlayerCreate,
    PlayerOptions,
    PlayerOut,
    PlayerUpdate,
)
from backend.utils.validators import COUNTRIES

router = APIRouter(prefix="/players", tags=["Players"])


@router.get("/options", response_model=PlayerOptions)
async def player_options(_: CurrentAdmin) -> PlayerOptions:
    return PlayerOptions(
        countries=list(COUNTRIES),
        categories=[str(category) for category in PlayerCategory],
        batting_styles=[str(style) for style in BattingStyle],
        min_base_price=MIN_BASE_PRICE,
        max_base_price=MAX_BASE_PRICE,
    )


@router.post("", response_model=PlayerOut, status_code=status.HTTP_201_CREATED)
async def create_player(body: PlayerCreate, _: CurrentAdmin, db: Db) -> PlayerOut:
    return PlayerOut.model_validate(await service.create_player(db, body))


@router.get("", response_model=Page[PlayerOut])
async def list_players(
    _: CurrentAdmin,
    db: Db,
    page: Annotated[PageParams, Depends(page_params)],
    q: Annotated[str | None, Query(max_length=80)] = None,
    category: PlayerCategory | None = None,
    country: str | None = None,
    overseas: bool | None = None,
    is_active: bool | None = None,
    sort: Literal["full_name", "base_price", "country", "created_at"] = "full_name",
    order: SortOrder = "asc",
) -> Page[PlayerOut]:
    items, total = await service.list_players(
        db,
        page,
        q=q,
        category=category,
        country=country,
        overseas=overseas,
        is_active=is_active,
        sort=sort,
        order=order,
    )
    return Page(
        items=[PlayerOut.model_validate(item) for item in items],
        total=total,
        page=page.page,
        page_size=page.page_size,
    )


@router.get("/{player_id}", response_model=PlayerOut)
async def get_player(player_id: str, _: CurrentAdmin, db: Db) -> PlayerOut:
    player = await service.get_player(db, parse_object_id(player_id, "Player"))
    return PlayerOut.model_validate(player)


@router.patch("/{player_id}", response_model=PlayerOut)
async def update_player(
    player_id: str, body: PlayerUpdate, _: CurrentAdmin, db: Db
) -> PlayerOut:
    player = await service.update_player(db, parse_object_id(player_id, "Player"), body)
    return PlayerOut.model_validate(player)


@router.delete("/{player_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_player(player_id: str, _: CurrentAdmin, db: Db) -> None:
    await service.delete_player(db, parse_object_id(player_id, "Player"))
