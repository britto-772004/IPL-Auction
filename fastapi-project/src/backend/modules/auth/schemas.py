from datetime import datetime

from pydantic import BaseModel, Field

from backend.core.constants import UserRole
from backend.core.ids import ObjectIdStr


class LoginRequest(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    password: str = Field(min_length=1, max_length=200)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_at: datetime


class UserOut(BaseModel):
    id: ObjectIdStr = Field(validation_alias="_id")
    username: str
    role: UserRole
    is_active: bool
    created_at: datetime
    last_login_at: datetime | None = None
