from datetime import UTC, date, datetime
from enum import StrEnum
from typing import Annotated, Any

from pydantic import (
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

from backend.core.constants import CRORE, LAKH, PlayerCategory
from backend.core.ids import ObjectIdStr
from backend.utils.validators import (
    BEST_BOWLING_PATTERN,
    is_overseas,
    normalize_country,
    parse_money,
)

MIN_BASE_PRICE = 1 * LAKH
MAX_BASE_PRICE = 50 * CRORE


class BattingStyle(StrEnum):
    RIGHT_HANDED = "right_handed"
    LEFT_HANDED = "left_handed"


def _money(value: Any) -> Any:
    return parse_money(value) if value is not None else value


def _datetime_to_date(value: Any) -> Any:
    return value.date() if isinstance(value, datetime) else value


Money = Annotated[int, BeforeValidator(_money)]
NonNegInt = Annotated[int, Field(ge=0, le=100_000)]
NonNegFloat = Annotated[float, Field(ge=0, le=1_000)]
PlayerDate = Annotated[date, BeforeValidator(_datetime_to_date)]


class PlayerStats(BaseModel):
    model_config = ConfigDict(extra="forbid")

    matches: NonNegInt | None = None
    runs: NonNegInt | None = None
    batting_average: NonNegFloat | None = None
    strike_rate: NonNegFloat | None = None
    centuries: NonNegInt | None = None
    half_centuries: NonNegInt | None = None
    wickets: NonNegInt | None = None
    bowling_average: NonNegFloat | None = None
    economy: NonNegFloat | None = None
    best_bowling: str | None = None
    catches: NonNegInt | None = None
    stumpings: NonNegInt | None = None

    @field_validator("best_bowling")
    @classmethod
    def _best_bowling(cls, value: str | None) -> str | None:
        if value is None or value == "":
            return None
        value = value.strip()
        if not BEST_BOWLING_PATTERN.match(value):
            raise ValueError("Use the format wickets/runs, e.g. 5/24")
        return value


class PlayerFields(BaseModel):
    full_name: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=2, max_length=80)
    ]
    short_name: (
        Annotated[str, StringConstraints(strip_whitespace=True, max_length=30)] | None
    ) = None
    country: str
    category: PlayerCategory
    date_of_birth: PlayerDate | None = None
    batting_style: BattingStyle | None = None
    bowling_style: (
        Annotated[str, StringConstraints(strip_whitespace=True, max_length=60)] | None
    ) = None
    base_price: Money
    stats: PlayerStats = Field(default_factory=PlayerStats)
    profile_image: Annotated[str, StringConstraints(max_length=500)] | None = None
    is_active: bool = True

    @field_validator("country")
    @classmethod
    def _country(cls, value: str) -> str:
        country = normalize_country(value)
        if not country:
            raise ValueError("Unknown country")
        return country

    @field_validator("date_of_birth")
    @classmethod
    def _dob(cls, value: date | None) -> date | None:
        if value is None:
            return None
        today = date.today()
        age = (
            today.year
            - value.year
            - ((today.month, today.day) < (value.month, value.day))
        )
        if not 14 <= age <= 60:
            raise ValueError("Player age must be between 14 and 60")
        return value

    @field_validator("base_price")
    @classmethod
    def _base_price(cls, value: int) -> int:
        if not MIN_BASE_PRICE <= value <= MAX_BASE_PRICE:
            raise ValueError("Base price must be between ₹1 lakh and ₹50 crore")
        if value % LAKH:
            raise ValueError("Base price must be a multiple of ₹1 lakh")
        return value

    @field_validator("short_name", "bowling_style", "profile_image")
    @classmethod
    def _blank_to_none(cls, value: str | None) -> str | None:
        return value or None

    @model_validator(mode="after")
    def _category_stats(self) -> "PlayerFields":
        if self.stats.stumpings and self.category != PlayerCategory.WICKET_KEEPER:
            raise ValueError("Only wicket keepers can have stumpings")
        return self

    def to_document(self) -> dict[str, Any]:
        doc = self.model_dump(mode="python")
        doc["category"] = str(self.category)
        doc["batting_style"] = str(self.batting_style) if self.batting_style else None
        if self.date_of_birth:
            doc["date_of_birth"] = datetime(
                self.date_of_birth.year,
                self.date_of_birth.month,
                self.date_of_birth.day,
                tzinfo=UTC,
            )
        doc["stats"] = self.stats.model_dump(exclude_none=True)
        return doc


class PlayerCreate(PlayerFields):
    pass


class PlayerUpdate(BaseModel):
    full_name: str | None = None
    short_name: str | None = None
    country: str | None = None
    category: PlayerCategory | None = None
    date_of_birth: date | None = None
    batting_style: BattingStyle | None = None
    bowling_style: str | None = None
    base_price: Money | None = None
    stats: PlayerStats | None = None
    profile_image: str | None = None
    is_active: bool | None = None


class PlayerOut(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: ObjectIdStr = Field(validation_alias="_id")
    full_name: str
    short_name: str | None
    country: str
    is_overseas: bool = False
    category: PlayerCategory
    date_of_birth: PlayerDate | None
    batting_style: BattingStyle | None
    bowling_style: str | None
    base_price: int
    stats: PlayerStats
    profile_image: str | None
    is_active: bool
    created_at: datetime
    updated_at: datetime

    @model_validator(mode="after")
    def _overseas(self) -> "PlayerOut":
        self.is_overseas = is_overseas(self.country)
        return self


class PlayerOptions(BaseModel):
    countries: list[str]
    categories: list[str]
    batting_styles: list[str]
    min_base_price: int
    max_base_price: int
