from dataclasses import dataclass
from datetime import date, datetime
from io import BytesIO
from typing import Any

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

from backend.utils.validators import COUNTRIES


@dataclass(frozen=True)
class Column:
    key: str
    header: str
    required: bool
    help: str
    width: int = 16


PLAYER_COLUMNS: tuple[Column, ...] = (
    Column("full_name", "Full Name", True, "Player's full name", 26),
    Column("short_name", "Short Name", False, "Display name, e.g. V Kohli", 18),
    Column(
        "country", "Country", True, "Choose from the list (India = not overseas)", 18
    ),
    Column(
        "category",
        "Category",
        True,
        "batsman, wicket_keeper, all_rounder or bowler",
        16,
    ),
    Column("date_of_birth", "Date of Birth", False, "YYYY-MM-DD", 15),
    Column("batting_style", "Batting Style", False, "right_handed or left_handed", 15),
    Column("bowling_style", "Bowling Style", False, "e.g. Right-arm fast", 20),
    Column(
        "base_price",
        "Base Price (₹)",
        True,
        "Whole rupees (20000000) or '2 Cr' / '50 L'; multiple of ₹1 lakh",
        18,
    ),
    Column("matches", "Matches", False, "Whole number", 10),
    Column("runs", "Runs", False, "Whole number", 10),
    Column("batting_average", "Batting Avg", False, "Decimal", 12),
    Column("strike_rate", "Strike Rate", False, "Decimal", 12),
    Column("centuries", "100s", False, "Whole number", 8),
    Column("half_centuries", "50s", False, "Whole number", 8),
    Column("wickets", "Wickets", False, "Whole number", 10),
    Column("bowling_average", "Bowling Avg", False, "Decimal", 12),
    Column("economy", "Economy", False, "Decimal", 10),
    Column("best_bowling", "Best Bowling", False, "wickets/runs, e.g. 5/24", 13),
    Column("catches", "Catches", False, "Whole number", 10),
    Column("stumpings", "Stumpings", False, "Whole number (wicket keepers only)", 11),
    Column("profile_image", "Profile Image URL", False, "Optional https:// URL", 30),
)

STAT_KEYS = (
    "matches",
    "runs",
    "batting_average",
    "strike_rate",
    "centuries",
    "half_centuries",
    "wickets",
    "bowling_average",
    "economy",
    "best_bowling",
    "catches",
    "stumpings",
)

_HEADER_LOOKUP = {
    **{column.header.lower(): column.key for column in PLAYER_COLUMNS},
    **{column.key: column.key for column in PLAYER_COLUMNS},
    "base price": "base_price",
    "dob": "date_of_birth",
}

SAMPLE_ROWS: tuple[tuple[Any, ...], ...] = (
    (
        "Virat Kohli",
        "V Kohli",
        "India",
        "batsman",
        "1988-11-05",
        "right_handed",
        "Right-arm medium",
        "2 Cr",
        252,
        8004,
        38.67,
        131.97,
        8,
        55,
        4,
        92.0,
        8.8,
        "2/25",
        116,
        None,
        None,
    ),
    (
        "Jasprit Bumrah",
        "J Bumrah",
        "India",
        "bowler",
        "1993-12-06",
        "right_handed",
        "Right-arm fast",
        20000000,
        133,
        69,
        6.9,
        89.6,
        0,
        0,
        165,
        22.5,
        7.3,
        "5/10",
        23,
        None,
        None,
    ),
)

MAX_IMPORT_ROWS = 1000


def build_player_template() -> bytes:
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Players"

    header_fill = PatternFill("solid", fgColor="1E3A8A")
    for index, column in enumerate(PLAYER_COLUMNS, start=1):
        cell = sheet.cell(row=1, column=index)
        cell.value = f"{column.header} *" if column.required else column.header
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal="center", vertical="center")
        sheet.column_dimensions[get_column_letter(index)].width = column.width
    sheet.freeze_panes = "A2"

    for row in SAMPLE_ROWS:
        sheet.append(list(row))

    lists = workbook.create_sheet("Lists")
    for row_index, country in enumerate(COUNTRIES, start=1):
        lists.cell(row=row_index, column=1, value=country)
    lists.sheet_state = "hidden"

    def add_list_validation(key: str, formula: str) -> None:
        letter = get_column_letter(
            next(i for i, c in enumerate(PLAYER_COLUMNS, start=1) if c.key == key)
        )
        validation = DataValidation(type="list", formula1=formula, allow_blank=True)
        validation.error = "Choose a value from the list"
        sheet.add_data_validation(validation)
        validation.add(f"{letter}2:{letter}{MAX_IMPORT_ROWS + 1}")

    add_list_validation("category", '"batsman,wicket_keeper,all_rounder,bowler"')
    add_list_validation("batting_style", '"right_handed,left_handed"')
    add_list_validation("country", f"Lists!$A$1:$A${len(COUNTRIES)}")

    instructions = workbook.create_sheet("Instructions")
    instructions.append(["Column", "Required", "How to fill"])
    for cell in instructions[1]:
        cell.font = Font(bold=True)
    for column in PLAYER_COLUMNS:
        instructions.append(
            [column.header, "Yes" if column.required else "No", column.help]
        )
    instructions.append([])
    instructions.append(
        ["Note", "", "Delete the two sample rows before uploading your own players."]
    )
    instructions.column_dimensions["A"].width = 20
    instructions.column_dimensions["B"].width = 10
    instructions.column_dimensions["C"].width = 70

    buffer = BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def _clean_cell(value: Any) -> Any:
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, float) and value.is_integer():
        return int(value)
    if isinstance(value, str):
        value = value.strip()
        return value or None
    return value


class WorkbookError(ValueError):
    pass


def read_player_rows(data: bytes) -> list[tuple[int, dict[str, Any]]]:
    try:
        workbook = load_workbook(BytesIO(data), read_only=True, data_only=True)
    except Exception as exc:
        raise WorkbookError("The file is not a valid .xlsx workbook") from exc

    sheet = workbook["Players"] if "Players" in workbook.sheetnames else workbook.active
    rows = sheet.iter_rows(values_only=True)
    try:
        header_row = next(rows)
    except StopIteration as exc:
        raise WorkbookError("The workbook is empty") from exc

    keys: list[str | None] = []
    for header in header_row:
        text = str(header or "").replace("*", "").strip().lower()
        keys.append(_HEADER_LOOKUP.get(text))

    missing = [
        column.header
        for column in PLAYER_COLUMNS
        if column.required and column.key not in keys
    ]
    if missing:
        raise WorkbookError(f"Missing required columns: {', '.join(missing)}")

    records: list[tuple[int, dict[str, Any]]] = []
    for row_number, row in enumerate(rows, start=2):
        record = {
            key: _clean_cell(value)
            for key, value in zip(keys, row, strict=False)
            if key is not None
        }
        if all(value is None for value in record.values()):
            continue
        records.append((row_number, record))
        if len(records) > MAX_IMPORT_ROWS:
            raise WorkbookError(f"A file can contain at most {MAX_IMPORT_ROWS} players")
    workbook.close()
    return records
