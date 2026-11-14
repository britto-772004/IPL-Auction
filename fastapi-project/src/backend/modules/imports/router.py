from fastapi import APIRouter, Response, UploadFile

from backend.core.exceptions import BusinessRuleError
from backend.modules.auth.dependencies import CurrentAdmin, Db
from backend.modules.imports import service
from backend.modules.imports.schemas import (
    ImportConfirmRequest,
    ImportPreview,
    ImportRecord,
    ImportResult,
)
from backend.utils.excel import WorkbookError, build_player_template, read_player_rows

router = APIRouter(prefix="/players", tags=["Player import"])

MAX_FILE_BYTES = 5 * 1024 * 1024
XLSX_MEDIA_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


@router.get("/template")
async def download_template(_: CurrentAdmin) -> Response:
    return Response(
        content=build_player_template(),
        media_type=XLSX_MEDIA_TYPE,
        headers={"Content-Disposition": 'attachment; filename="players_template.xlsx"'},
    )


@router.post("/import/preview", response_model=ImportPreview)
async def preview_import(file: UploadFile, _: CurrentAdmin, db: Db) -> ImportPreview:
    data = await file.read(MAX_FILE_BYTES + 1)
    if len(data) > MAX_FILE_BYTES:
        raise BusinessRuleError("The file must be 5 MB or smaller")
    if not data.startswith(b"PK"):
        raise BusinessRuleError("Upload an .xlsx file created from the template")
    try:
        raw_rows = read_player_rows(data)
    except WorkbookError as exc:
        raise BusinessRuleError(str(exc)) from exc
    if not raw_rows:
        raise BusinessRuleError("The workbook has no player rows")

    records = [
        (row_number, ImportRecord.model_validate(record))
        for row_number, record in raw_rows
    ]
    rows, _ = await service.validate_rows(db, records)
    return service.build_preview(rows)


@router.post("/import/confirm", response_model=ImportResult)
async def confirm_import(
    body: ImportConfirmRequest, _: CurrentAdmin, db: Db
) -> ImportResult:
    imported = await service.confirm_import(db, body.rows)
    return ImportResult(imported=imported)
