from datetime import datetime, timedelta, timezone
import logging
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials
import jwt
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.deps import bearer_scheme, get_current_user, require_admin
from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    revoke_token_jti,
    verify_password,
)
from app.models.otp import EmailOTPVerification
from app.models.user import User
from app.schemas.auth import (
    AuthResponse,
    LoginRequest,
    OTPRequestResponse,
    RegisterRequest,
    ResendOTPRequest,
    UserResponse,
    VerifyOTPRequest,
)
from app.services.email_service import EmailDeliveryError, send_registration_otp_email
from app.services.otp_service import as_utc, generate_otp_code, hash_otp_code, verify_otp_code

logger = logging.getLogger(__name__)
router = APIRouter(prefix='/api/v1/auth', tags=['Authentication'])

MAX_OTP_SENDS_PER_WINDOW = 5
RATE_LIMIT_WINDOW_MINUTES = 60


def _purge_expired_otps(db: Session, now: datetime) -> None:
    """Safely remove expired pending OTP records."""
    db.execute(
        delete(EmailOTPVerification).where(EmailOTPVerification.expires_at < now)
    )


def _send_otp_or_503(
    to_email: str,
    name: str,
    otp_code: str,
    settings,
) -> None:
    try:
        sent = send_registration_otp_email(
            to_email=to_email,
            name=name,
            otp_code=otp_code,
            expire_minutes=settings.otp_expire_minutes,
            settings=settings,
        )
    except (EmailDeliveryError, OSError) as exc:
        logger.error('Failed to send registration OTP email: %s', type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail='Verification email service is temporarily unavailable. Please try again shortly.',
        ) from exc

    if not sent:
        logger.error('Registration OTP email was not sent because email delivery is not configured.')
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail='Verification email service is temporarily unavailable. Please try again shortly.',
        )


@router.post('/register', response_model=OTPRequestResponse, status_code=status.HTTP_202_ACCEPTED)
def register_customer(payload: RegisterRequest, db: Session = Depends(get_db)):
    settings = get_settings()
    normalized_email = payload.email.strip().lower()
    existing_user = db.scalar(select(User).where(User.email == normalized_email))
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail='An account with this email already exists.',
        )

    now = datetime.now(timezone.utc)
    _purge_expired_otps(db, now)

    pending = db.scalar(
        select(EmailOTPVerification)
        .where(EmailOTPVerification.email == normalized_email)
        .with_for_update()
    )

    if pending:
        elapsed = (now - as_utc(pending.last_sent_at)).total_seconds()
        if elapsed < settings.otp_resend_cooldown_seconds:
            wait_seconds = int(settings.otp_resend_cooldown_seconds - elapsed)
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f'Please wait {max(1, wait_seconds)} seconds before requesting another verification code.',
            )

        window_elapsed = (now - as_utc(pending.created_at)).total_seconds()
        if window_elapsed < RATE_LIMIT_WINDOW_MINUTES * 60:
            if pending.send_count >= MAX_OTP_SENDS_PER_WINDOW:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail='Too many verification code requests. Please try again later.',
                )
            next_send_count = pending.send_count + 1
            created_at = pending.created_at
        else:
            next_send_count = 1
            created_at = now
    else:
        next_send_count = 1
        created_at = now

    otp_code = generate_otp_code()
    otp_hash = hash_otp_code(normalized_email, otp_code, settings=settings)
    expires_at = now + timedelta(minutes=settings.otp_expire_minutes)
    password_hash = hash_password(payload.password)
    clean_name = payload.name.strip()
    clean_phone = payload.phone.strip() if payload.phone else None

    # Deliver OTP before persisting cooldown/record so SMTP failures don't lock the user out
    _send_otp_or_503(normalized_email, clean_name, otp_code, settings)

    if pending:
        pending.name = clean_name
        pending.phone = clean_phone
        pending.password_hash = password_hash
        pending.otp_hash = otp_hash
        pending.expires_at = expires_at
        pending.attempts = 0
        pending.max_attempts = settings.otp_max_attempts
        pending.is_used = False
        pending.send_count = next_send_count
        pending.last_sent_at = now
        pending.created_at = created_at
    else:
        db.add(
            EmailOTPVerification(
                email=normalized_email,
                name=clean_name,
                phone=clean_phone,
                password_hash=password_hash,
                otp_hash=otp_hash,
                expires_at=expires_at,
                attempts=0,
                max_attempts=settings.otp_max_attempts,
                is_used=False,
                send_count=1,
                last_sent_at=now,
                created_at=created_at,
            )
        )

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail='A registration request for this email is already in progress. Please try again.',
        ) from exc

    return OTPRequestResponse(
        detail='A 6-digit verification code has been sent to your email.',
        email=normalized_email,
        expires_in_seconds=settings.otp_expire_minutes * 60,
        resend_cooldown_seconds=settings.otp_resend_cooldown_seconds,
    )


@router.post('/register/verify-otp', response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def verify_registration_otp(payload: VerifyOTPRequest, db: Session = Depends(get_db)):
    settings = get_settings()
    normalized_email = payload.email.strip().lower()

    existing_user = db.scalar(select(User).where(User.email == normalized_email))
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail='An account with this email already exists.',
        )

    pending = db.scalar(
        select(EmailOTPVerification)
        .where(EmailOTPVerification.email == normalized_email)
        .with_for_update()
    )
    if not pending:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail='No pending registration found for this email. Please sign up again.',
        )

    if pending.is_used:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail='This verification code has already been used.',
        )

    if pending.attempts >= pending.max_attempts:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail='Maximum verification attempts exceeded. Please request a new code.',
        )

    now = datetime.now(timezone.utc)
    if now > as_utc(pending.expires_at):
        db.delete(pending)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail='Verification code has expired. Please request a new code.',
        )

    if not verify_otp_code(normalized_email, payload.otp, pending.otp_hash, settings=settings):
        pending.attempts += 1
        db.commit()
        remaining = max(0, pending.max_attempts - pending.attempts)
        if remaining == 0:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail='Maximum verification attempts exceeded. Please request a new code.',
            )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f'Invalid verification code. {remaining} attempt(s) remaining.',
        )

    user = User(
        name=pending.name,
        email=normalized_email,
        password_hash=pending.password_hash,
        role='customer',
        phone=pending.phone,
        is_active=True,
    )
    db.add(user)
    # Delete pending OTP record atomically once verified account is created
    db.delete(pending)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail='An account with this email already exists.',
        ) from exc

    db.refresh(user)
    token = create_access_token(str(user.id), user.role)
    return AuthResponse(access_token=token, user=UserResponse.from_user(user))


@router.post('/register/resend-otp', response_model=OTPRequestResponse)
def resend_registration_otp(payload: ResendOTPRequest, db: Session = Depends(get_db)):
    settings = get_settings()
    normalized_email = payload.email.strip().lower()

    if db.scalar(select(User).where(User.email == normalized_email)):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail='An account with this email already exists.',
        )

    pending = db.scalar(
        select(EmailOTPVerification)
        .where(EmailOTPVerification.email == normalized_email)
        .with_for_update()
    )
    if not pending:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail='No pending registration found for this email.',
        )

    now = datetime.now(timezone.utc)
    elapsed = (now - as_utc(pending.last_sent_at)).total_seconds()
    if elapsed < settings.otp_resend_cooldown_seconds:
        wait_seconds = int(settings.otp_resend_cooldown_seconds - elapsed)
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f'Please wait {max(1, wait_seconds)} seconds before requesting another verification code.',
        )

    window_elapsed = (now - as_utc(pending.created_at)).total_seconds()
    if window_elapsed < RATE_LIMIT_WINDOW_MINUTES * 60:
        if pending.send_count >= MAX_OTP_SENDS_PER_WINDOW:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail='Too many verification code requests. Please try again later.',
            )
        next_send_count = pending.send_count + 1
        created_at = pending.created_at
    else:
        next_send_count = 1
        created_at = now

    otp_code = generate_otp_code()
    # Send before committing so SMTP errors do not consume the resend cooldown
    _send_otp_or_503(normalized_email, pending.name, otp_code, settings)

    pending.otp_hash = hash_otp_code(normalized_email, otp_code, settings=settings)
    pending.expires_at = now + timedelta(minutes=settings.otp_expire_minutes)
    pending.attempts = 0
    pending.max_attempts = settings.otp_max_attempts
    pending.is_used = False
    pending.send_count = next_send_count
    pending.created_at = created_at
    pending.last_sent_at = now
    db.commit()

    return OTPRequestResponse(
        detail='A new 6-digit verification code has been sent to your email.',
        email=normalized_email,
        expires_in_seconds=settings.otp_expire_minutes * 60,
        resend_cooldown_seconds=settings.otp_resend_cooldown_seconds,
    )


@router.post('/login', response_model=AuthResponse)
def login_customer(payload: LoginRequest, db: Session = Depends(get_db)):
    normalized_email = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == normalized_email))
    if not user:
        pending = db.scalar(
            select(EmailOTPVerification).where(
                EmailOTPVerification.email == normalized_email,
                EmailOTPVerification.is_used.is_(False),
            )
        )
        if pending:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail='Please verify your email with the OTP sent to complete registration.',
            )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail='Invalid email or password.',
        )

    if not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail='Invalid email or password.',
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail='This account has been deactivated.',
        )
    if user.role != 'customer':
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail='Use the Administrator Sign In portal for admin accounts.',
        )

    token = create_access_token(str(user.id), user.role)
    return AuthResponse(access_token=token, user=UserResponse.from_user(user))


@router.post('/admin/login', response_model=AuthResponse)
def login_admin(payload: LoginRequest, db: Session = Depends(get_db)):
    normalized_email = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == normalized_email))
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail='Invalid administrator credentials.',
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail='This administrator account is inactive.',
        )
    if user.role != 'admin':
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail='Administrator privileges are required.',
        )

    token = create_access_token(str(user.id), user.role)
    return AuthResponse(access_token=token, user=UserResponse.from_user(user))


@router.get('/me', response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return UserResponse.from_user(current_user)


@router.post('/logout')
def logout(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
):
    if credentials and credentials.credentials:
        try:
            payload = decode_access_token(credentials.credentials)
            revoke_token_jti(payload.get('jti'))
        except jwt.InvalidTokenError:
            pass
    return {'detail': 'Signed out successfully.'}


@router.get('/admin/verify')
def verify_admin_access(admin_user: User = Depends(require_admin)):
    return {'status': 'ok', 'role': admin_user.role, 'email': admin_user.email}
