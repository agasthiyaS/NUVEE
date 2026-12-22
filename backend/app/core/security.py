import uuid
from datetime import datetime, timedelta, timezone
import jwt
from pwdlib import PasswordHash
from app.core.config import get_settings

password_hasher = PasswordHash.recommended()
settings = get_settings()

# Lightweight in-memory JTI revocation set for logout token invalidation
_REVOKED_JTIS: set[str] = set()


def hash_password(password: str) -> str:
    return password_hasher.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return password_hasher.verify(plain_password, hashed_password)


def create_access_token(user_id: str, role: str) -> str:
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=settings.jwt_expire_minutes)
    payload = {
        'sub': user_id,
        'role': role,
        'jti': str(uuid.uuid4()),
        'iat': now,
        'exp': expire,
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> dict:
    return jwt.decode(
        token,
        settings.jwt_secret_key,
        algorithms=[settings.jwt_algorithm],
    )


def revoke_token_jti(jti: str | None) -> None:
    if jti:
        _REVOKED_JTIS.add(jti)


def is_token_revoked(jti: str | None) -> bool:
    return bool(jti and jti in _REVOKED_JTIS)
