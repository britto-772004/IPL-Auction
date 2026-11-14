from pydantic import BaseModel, ConfigDict, Field

Cell = str | int | float | None


class ImportRecord(BaseModel):
    model_config = ConfigDict(extra="ignore")

    full_name: Cell = None
    short_name: Cell = None
    country: Cell = None
    category: Cell = None
    date_of_birth: Cell = None
    batting_style: Cell = None
    bowling_style: Cell = None
    base_price: Cell = None
    matches: Cell = None
    runs: Cell = None
    batting_average: Cell = None
    strike_rate: Cell = None
    centuries: Cell = None
    half_centuries: Cell = None
    wickets: Cell = None
    bowling_average: Cell = None
    economy: Cell = None
    best_bowling: Cell = None
    catches: Cell = None
    stumpings: Cell = None
    profile_image: Cell = None


class FieldError(BaseModel):
    field: str
    message: str


class ImportRow(BaseModel):
    row_number: int
    data: ImportRecord
    errors: list[FieldError]
    is_valid: bool


class ImportPreview(BaseModel):
    rows: list[ImportRow]
    total_rows: int
    valid_rows: int
    invalid_rows: int


class ImportConfirmRow(BaseModel):
    row_number: int
    data: ImportRecord


class ImportConfirmRequest(BaseModel):
    rows: list[ImportConfirmRow] = Field(min_length=1, max_length=1000)


class ImportResult(BaseModel):
    imported: int
