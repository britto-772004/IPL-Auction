import hashlib
import hmac
import secrets
from datetime import UTC, datetime, timedelta
from typing import Any, Literal

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from backend.core.config import settings
from backend.core.exceptions import UnauthorizedError

TokenType = Literal["access", "refresh"]

_password_hasher = PasswordHasher()
_JWT_ALGORITHM = "HS256"


def hash_password(password: str) -> str:
    return _password_hasher.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    try:
        return _password_hasher.verify(password_hash, password)
    except (VerificationError, InvalidHashError):
        return False


def create_token(
    subject: str, token_type: TokenType, token_version: int
) -> tuple[str, datetime]:
    now = datetime.now(UTC)
    ttl = (
        timedelta(minutes=settings.jwt_access_ttl_minutes)
        if token_type == "access"
        else timedelta(days=settings.jwt_refresh_ttl_days)
    )
    expires_at = now + ttl
    payload = {
        "sub": subject,
        "type": token_type,
        "ver": token_version,
        "iat": now,
        "exp": expires_at,
        "jti": secrets.token_urlsafe(8),
    }
    return jwt.encode(
        payload, settings.jwt_secret, algorithm=_JWT_ALGORITHM
    ), expires_at


def decode_token(token: str, expected_type: TokenType) -> dict[str, Any]:
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[_JWT_ALGORITHM])
    except jwt.ExpiredSignatureError as exc:
        raise UnauthorizedError("Token has expired") from exc
    except jwt.PyJWTError as exc:
        raise UnauthorizedError("Invalid token") from exc
    if payload.get("type") != expected_type:
        raise UnauthorizedError("Invalid token type")
    return payload


def generate_secret_token(num_bytes: int = 32) -> str:
    return secrets.token_urlsafe(num_bytes)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def sign_value(value: str, length: int = 32) -> str:
    digest = hmac.new(settings.jwt_secret.encode(), value.encode(), hashlib.sha256)
    return digest.hexdigest()[:length]


def signatures_match(expected: str, provided: str) -> bool:
    return hmac.compare_digest(expected, provided)
