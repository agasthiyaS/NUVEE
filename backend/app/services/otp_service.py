"""Cryptographically secure 6-digit OTP generation and HMAC-SHA256 verification."""

import hashlib
import hmac
import secrets
from datetime import datetime, timezone

from app.core.config import Settings, get_settings


def generate_otp_code() -> str:
    return f'{secrets.randbelow(1_000_000):06d}'


def hash_otp_code(email: str, otp_code: str, settings: Settings | None = None) -> str:
    cfg = settings or get_settings()
    secret = cfg.effective_otp_secret.encode('utf-8')
    message = f'{email.strip().lower()}:{otp_code.strip()}'.encode('utf-8')
    return hmac.new(secret, message, hashlib.sha256).hexdigest()


def verify_otp_code(
    email: str,
    otp_code: str,
    stored_hash: str,
    settings: Settings | None = None,
) -> bool:
    expected = hash_otp_code(email, otp_code, settings=settings)
    return hmac.compare_digest(expected, stored_hash)


def as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)
