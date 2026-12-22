from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials
import jwt
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import bearer_scheme, get_current_user, require_admin
from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    revoke_token_jti,
    verify_password,
)
from app.models.user import User
from app.schemas.auth import AuthResponse, LoginRequest, RegisterRequest, UserResponse

router = APIRouter(prefix='/api/v1/auth', tags=['Authentication'])


@router.post('/register', response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register_customer(payload: RegisterRequest, db: Session = Depends(get_db)):
    normalized_email = payload.email.strip().lower()
    existing = db.scalar(select(User).where(User.email == normalized_email))
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail='An account with this email already exists.',
        )

    # Always force role='customer' on public registration
    user = User(
        name=payload.name.strip(),
        email=normalized_email,
        password_hash=hash_password(payload.password),
        role='customer',
        phone=payload.phone.strip() if payload.phone else None,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(str(user.id), user.role)
    return AuthResponse(access_token=token, user=UserResponse.from_user(user))


@router.post('/login', response_model=AuthResponse)
def login_customer(payload: LoginRequest, db: Session = Depends(get_db)):
    normalized_email = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == normalized_email))
    if not user or not verify_password(payload.password, user.password_hash):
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
