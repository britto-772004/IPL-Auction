from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from backend.core.ids import ObjectIdStr
from backend.utils.validators import HEX_COLOR_PATTERN

HexColor = Annotated[str, StringConstraints(pattern=HEX_COLOR_PATTERN)]
Name = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=2, max_length=60)
]
ShortName = Annotated[
    str,
    StringConstraints(strip_whitespace=True, to_upper=True, pattern=r"^[A-Z0-9]{2,5}$"),
]
Text = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)
]


class HomeGround(BaseModel):
    stadium: Text
    city: Text
    state: Text
    country: Text


class TeamCreate(BaseModel):
    name: Name
    short_name: ShortName
    logo_url: Annotated[str, StringConstraints(max_length=500)] | None = None
    home_ground: HomeGround
    primary_color: HexColor = "#1E3A8A"
    secondary_color: HexColor = "#F59E0B"
    is_active: bool = True


class TeamUpdate(BaseModel):
    name: Name | None = None
    short_name: ShortName | None = None
    logo_url: Annotated[str, StringConstraints(max_length=500)] | None = None
    home_ground: HomeGround | None = None
    primary_color: HexColor | None = None
    secondary_color: HexColor | None = None
    is_active: bool | None = None


class TeamOut(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: ObjectIdStr = Field(validation_alias="_id")
    name: str
    short_name: str
    logo_url: str | None
    home_ground: HomeGround
    primary_color: str
    secondary_color: str
    is_active: bool
    created_at: datetime
    updated_at: datetime
