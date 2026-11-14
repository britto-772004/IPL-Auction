from typing import Annotated, Any

from bson import ObjectId
from bson.errors import InvalidId
from pydantic import BeforeValidator

from backend.core.exceptions import NotFoundError


def _to_str(value: Any) -> Any:
    return str(value) if isinstance(value, ObjectId) else value


ObjectIdStr = Annotated[str, BeforeValidator(_to_str)]


def parse_object_id(value: str, label: str = "Resource") -> ObjectId:
    try:
        return ObjectId(value)
    except (InvalidId, TypeError) as exc:
        raise NotFoundError(f"{label} not found") from exc


def parse_object_ids(values: list[str], label: str = "Resource") -> list[ObjectId]:
    return [parse_object_id(value, label) for value in values]
