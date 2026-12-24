import uuid
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.main import app
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models.otp import EmailOTPVerification
from app.models.user import User
from app.routers import auth as auth_router

client = TestClient(app)


@pytest.fixture()
def test_emails():
    suffix = uuid.uuid4().hex[:8]
    customer_email = f'test_cust_{suffix}@example.com'
    admin_email = f'test_admin_{suffix}@example.com'
    yield customer_email, admin_email
    # Cleanup test rows
    with SessionLocal() as db:
        db.execute(delete(EmailOTPVerification).where(EmailOTPVerification.email == customer_email))
        db.execute(delete(User).where(User.email.in_([customer_email, admin_email])))
        db.commit()


def test_auth_and_rbac_flow(test_emails, monkeypatch):
    customer_email, admin_email = test_emails
    sent_otps: dict[str, str] = {}

    def fake_send_otp(to_email, name, otp_code, expire_minutes=5, settings=None):
        sent_otps[to_email] = otp_code
        return True

    monkeypatch.setattr(auth_router, 'send_registration_otp_email', fake_send_otp)

    # 1. Customer registration requests OTP (HTTP 202) — user is NOT created yet
    reg_res = client.post(
        '/api/v1/auth/register',
        json={
            'name': 'Test Client',
            'email': customer_email,
            'password': 'StrongPassword123',
        },
    )
    assert reg_res.status_code == 202, reg_res.text
    assert 'otp' not in reg_res.json()
    otp_code = sent_otps[customer_email]
    assert len(otp_code) == 6 and otp_code.isdigit()

    # 2. Unverified customer cannot log in before OTP verification (403)
    unverified_login = client.post(
        '/api/v1/auth/login',
        json={'email': customer_email, 'password': 'StrongPassword123'},
    )
    assert unverified_login.status_code == 403

    # 3. Verify OTP completes registration and creates customer account (201)
    verify_res = client.post(
        '/api/v1/auth/register/verify-otp',
        json={'email': customer_email, 'otp': otp_code},
    )
    assert verify_res.status_code == 201, verify_res.text
    reg_data = verify_res.json()
    assert reg_data['user']['role'] == 'customer'
    assert reg_data['access_token']

    # 4. Duplicate email registration blocked (409)
    dup_res = client.post(
        '/api/v1/auth/register',
        json={
            'name': 'Duplicate Client',
            'email': customer_email,
            'password': 'StrongPassword123',
        },
    )
    assert dup_res.status_code == 409

    # 5. Invalid password rejected (401)
    bad_login = client.post(
        '/api/v1/auth/login',
        json={'email': customer_email, 'password': 'WrongPassword'},
    )
    assert bad_login.status_code == 401

    # 6. Verified customer login succeeds (200)
    cust_login = client.post(
        '/api/v1/auth/login',
        json={'email': customer_email, 'password': 'StrongPassword123'},
    )
    assert cust_login.status_code == 200
    cust_token = cust_login.json()['access_token']

    # 7. Accessing protected endpoint without auth fails (401)
    no_auth = client.get('/api/v1/auth/me')
    assert no_auth.status_code == 401

    # 8. Authenticated /me succeeds for customer
    me_res = client.get(
        '/api/v1/auth/me',
        headers={'Authorization': f'Bearer {cust_token}'},
    )
    assert me_res.status_code == 200
    assert me_res.json()['email'] == customer_email

    # 9. Customer attempting to access admin endpoint is forbidden (403)
    cust_admin_res = client.get(
        '/api/v1/auth/admin/verify',
        headers={'Authorization': f'Bearer {cust_token}'},
    )
    assert cust_admin_res.status_code == 403

    # 10. Customer cannot log in via admin login endpoint (403)
    cust_admin_login = client.post(
        '/api/v1/auth/admin/login',
        json={'email': customer_email, 'password': 'StrongPassword123'},
    )
    assert cust_admin_login.status_code == 403

    # 11. Create admin directly in DB (simulating create_admin.py) & test admin login + access
    with SessionLocal() as db:
        admin_user = User(
            name='Test Admin',
            email=admin_email,
            password_hash=hash_password('AdminSecret123!'),
            role='admin',
            is_active=True,
        )
        db.add(admin_user)
        db.commit()

    admin_login = client.post(
        '/api/v1/auth/admin/login',
        json={'email': admin_email, 'password': 'AdminSecret123!'},
    )
    assert admin_login.status_code == 200
    admin_token = admin_login.json()['access_token']

    admin_verify = client.get(
        '/api/v1/auth/admin/verify',
        headers={'Authorization': f'Bearer {admin_token}'},
    )
    assert admin_verify.status_code == 200
    assert admin_verify.json()['role'] == 'admin'

    # 12. Logout invalidates token on backend
    logout_res = client.post(
        '/api/v1/auth/logout',
        headers={'Authorization': f'Bearer {admin_token}'},
    )
    assert logout_res.status_code == 200

    after_logout = client.get(
        '/api/v1/auth/me',
        headers={'Authorization': f'Bearer {admin_token}'},
    )
    assert after_logout.status_code == 401
