import re
from typing import Any

from pydantic import ValidationError
from pymongo.asynchronous.database import AsyncDatabase

from backend.core.constants import Collection
from backend.core.exceptions import BusinessRuleError
from backend.core.time import utc_now
from backend.modules.imports.schemas import (
    FieldError,
    ImportConfirmRow,
    ImportPreview,
    ImportRecord,
    ImportRow,
)
from backend.modules.players.schemas import PlayerCreate
from backend.utils.excel import STAT_KEYS
from backend.utils.validators import normalize_country

_CATEGORY_ALIASES = {
    "batsman": "batsman",
    "batter": "batsman",
    "bat": "batsman",
    "wicketkeeper": "wicket_keeper",
    "keeper": "wicket_keeper",
    "wk": "wicket_keeper",
    "allrounder": "all_rounder",
    "ar": "all_rounder",
    "bowler": "bowler",
    "bowl": "bowler",
}
_BATTING_ALIASES = {
    "right": "right_handed",
    "righthanded": "right_handed",
    "righthand": "right_handed",
    "righthandbat": "right_handed",
    "rhb": "right_handed",
    "left": "left_handed",
    "lefthanded": "left_handed",
    "lefthand": "left_handed",
    "lefthandbat": "left_handed",
    "lhb": "left_handed",
}


def _alias(value: Any, aliases: dict[str, str]) -> Any:
    if not isinstance(value, str):
        return value
    key = re.sub(r"[^a-z]", "", value.lower())
    return aliases.get(key, value)


def _to_player_payload(record: ImportRecord) -> dict[str, Any]:
    raw = record.model_dump()
    stats = {key: raw.pop(key) for key in STAT_KEYS}
    raw["stats"] = {
        key: str(value) if key == "best_bowling" and value is not None else value
        for key, value in stats.items()
        if value is not None
    }
    raw["category"] = _alias(raw["category"], _CATEGORY_ALIASES)
    raw["batting_style"] = _alias(raw["batting_style"], _BATTING_ALIASES)
    for key in ("full_name", "short_name", "country", "bowling_style", "profile_image"):
        if raw[key] is not None:
            raw[key] = str(raw[key])
    return {key: value for key, value in raw.items() if value is not None}


def _validation_errors(exc: ValidationError) -> list[FieldError]:
    errors = []
    for error in exc.errors():
        loc = [str(part) for part in error["loc"]]
        field = loc[-1] if loc else "row"
        message = error["msg"].removeprefix("Value error, ")
        errors.append(FieldError(field=field, message=message))
    return errors


def _identity(full_name: Any, country: Any) -> tuple[str, str] | None:
    if not full_name or not country:
        return None
    normalized_country = normalize_country(str(country)) or str(country)
    return (re.sub(r"\s+", " ", str(full_name)).strip().lower(), normalized_country)


async def _existing_identities(
    db: AsyncDatabase, identities: set[tuple[str, str]]
) -> set[tuple[str, str]]:
    if not identities:
        return set()
    names = [
        {"full_name": {"$regex": f"^{re.escape(name)}$", "$options": "i"}}
        for name, _ in identities
    ]
    cursor = db[Collection.PLAYERS].find({"$or": names}, {"full_name": 1, "country": 1})
    found = set()
    async for player in cursor:
        identity = _identity(player["full_name"], player["country"])
        if identity in identities:
            found.add(identity)
    return found


async def validate_rows(
    db: AsyncDatabase, rows: list[tuple[int, ImportRecord]]
) -> tuple[list[ImportRow], list[PlayerCreate]]:
    identities = {
        identity
        for _, record in rows
        if (identity := _identity(record.full_name, record.country))
    }
    existing = await _existing_identities(db, identities)

    seen: dict[tuple[str, str], int] = {}
    results: list[ImportRow] = []
    players: list[PlayerCreate] = []
    for row_number, record in rows:
        errors: list[FieldError] = []
        player: PlayerCreate | None = None
        try:
            player = PlayerCreate.model_validate(_to_player_payload(record))
        except ValidationError as exc:
            errors.extend(_validation_errors(exc))

        identity = _identity(record.full_name, record.country)
        if identity:
            if identity in existing:
                errors.append(
                    FieldError(
                        field="full_name",
                        message="A player with this name and country already exists",
                    )
                )
            if identity in seen:
                errors.append(
                    FieldError(
                        field="full_name",
                        message=f"Duplicate of row {seen[identity]} in this file",
                    )
                )
            else:
                seen[identity] = row_number

        results.append(
            ImportRow(
                row_number=row_number,
                data=record,
                errors=errors,
                is_valid=not errors,
            )
        )
        if player and not errors:
            players.append(player)
    return results, players


def build_preview(rows: list[ImportRow]) -> ImportPreview:
    valid = sum(1 for row in rows if row.is_valid)
    return ImportPreview(
        rows=rows,
        total_rows=len(rows),
        valid_rows=valid,
        invalid_rows=len(rows) - valid,
    )


async def confirm_import(db: AsyncDatabase, rows: list[ImportConfirmRow]) -> int:
    results, players = await validate_rows(
        db, [(row.row_number, row.data) for row in rows]
    )
    invalid = [row for row in results if not row.is_valid]
    if invalid:
        raise BusinessRuleError(
            f"{len(invalid)} row(s) are invalid. Fix or remove them before importing.",
            details=[row.model_dump() for row in invalid],
        )

    now = utc_now()
    documents = [
        {**player.to_document(), "created_at": now, "updated_at": now}
        for player in players
    ]
    await db[Collection.PLAYERS].insert_many(documents)
    return len(documents)
