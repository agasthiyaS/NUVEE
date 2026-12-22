"""
Secure Initial Admin Creation Script
------------------------------------
Creates the initial administrator account without hardcoding credentials.
Reads from NUVEE_ADMIN_NAME / NUVEE_ADMIN_EMAIL / NUVEE_ADMIN_PASSWORD if set,
or prompts interactively (with masked password input).

Usage (from backend/):
  python -m app.cli.create_admin
"""

import getpass
import os
import sys
from sqlalchemy import select
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models.user import User


def main() -> int:
    name = os.getenv('NUVEE_ADMIN_NAME') or input('Admin Full Name: ').strip()
    email = (os.getenv('NUVEE_ADMIN_EMAIL') or input('Admin Email: ')).strip().lower()
    password = os.getenv('NUVEE_ADMIN_PASSWORD') or getpass.getpass('Admin Password (min 8 chars): ')

    if not name or '@' not in email or len(password) < 8:
        print('Error: Provide a valid name, email, and a password of at least 8 characters.')
        return 1

    with SessionLocal() as db:
        existing = db.scalar(select(User).where(User.email == email))
        if existing:
            print(f'Admin/user with email {email} already exists (role={existing.role}).')
            return 1

        admin = User(
            name=name,
            email=email,
            password_hash=hash_password(password),
            role='admin',
            is_active=True,
        )
        db.add(admin)
        db.commit()
        print(f'Created initial admin account for {email}.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
