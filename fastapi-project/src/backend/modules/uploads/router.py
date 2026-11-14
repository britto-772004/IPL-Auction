from fastapi import APIRouter, UploadFile
from pydantic import BaseModel

from backend.core.exceptions import BusinessRuleError
from backend.modules.auth.dependencies import CurrentAdmin
from backend.utils.storage import upload_image
from backend.utils.validators import IMAGE_EXTENSIONS, detect_image_type

router = APIRouter(prefix="/uploads", tags=["Uploads"])

MAX_IMAGE_BYTES = 2 * 1024 * 1024


class UploadOut(BaseModel):
    url: str


@router.post("/images", response_model=UploadOut)
async def upload(file: UploadFile, _: CurrentAdmin) -> UploadOut:
    data = await file.read(MAX_IMAGE_BYTES + 1)
    if len(data) > MAX_IMAGE_BYTES:
        raise BusinessRuleError("Image must be 2 MB or smaller")
    content_type = detect_image_type(data)
    if not content_type:
        raise BusinessRuleError("Only PNG, JPEG or WebP images are allowed")
    url = await upload_image(data, content_type, IMAGE_EXTENSIONS[content_type])
    return UploadOut(url=url)
