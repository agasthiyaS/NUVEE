import uuid
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.main import app
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models.user import User

client = TestClient(app)


@pytest.fixture()
def test_emails():
    suffix = uuid.uuid4().hex[:8]
    customer_email = f'test_cust_{suffix}@example.com'
    admin_email = f'test_admin_{suffix}@example.com'
    yield customer_email, admin_email
    # Cleanup test rows
    with SessionLocal() as db:
        db.execute(delete(User).where(User.email.in_([customer_email, admin_email])))
        db.commit()


def test_auth_and_rbac_flow(test_emails):
    customer_email, admin_email = test_emails

    # 1. Customer registration
    reg_res = client.post(
        '/api/v1/auth/register',
        json={
            'name': 'Test Client',
            'email': customer_email,
            'password': 'StrongPassword123',
        },
    )
    assert reg_res.status_code == 201, reg_res.text
    reg_data = reg_res.json()
    assert reg_data['user']['role'] == 'customer'
    assert reg_data['access_token']

    # 2. Duplicate email registration blocked
    dup_res = client.post(
        '/api/v1/auth/register',
        json={
            'name': 'Duplicate Client',
            'email': customer_email,
            'password': 'StrongPassword123',
        },
    )
    assert dup_res.status_code == 409

    # 3. Invalid password rejected
    bad_login = client.post(
        '/api/v1/auth/login',
        json={'email': customer_email, 'password': 'WrongPassword'},
    )
    assert bad_login.status_code == 401

    # 4. Customer login succeeds
    cust_login = client.post(
        '/api/v1/auth/login',
        json={'email': customer_email, 'password': 'StrongPassword123'},
    )
    assert cust_login.status_code == 200
    cust_token = cust_login.json()['access_token']

    # 5. Accessing protected endpoint without auth fails (401)
    no_auth = client.get('/api/v1/auth/me')
    assert no_auth.status_code == 401

    # 6. Authenticated /me succeeds for customer
    me_res = client.get(
        '/api/v1/auth/me',
        headers={'Authorization': f'Bearer {cust_token}'},
    )
    assert me_res.status_code == 200
    assert me_res.json()['email'] == customer_email

    # 7. Customer attempting to access admin endpoint is forbidden (403)
    cust_admin_res = client.get(
        '/api/v1/auth/admin/verify',
        headers={'Authorization': f'Bearer {cust_token}'},
    )
    assert cust_admin_res.status_code == 403

    # 8. Customer cannot log in via admin login endpoint (403)
    cust_admin_login = client.post(
        '/api/v1/auth/admin/login',
        json={'email': customer_email, 'password': 'StrongPassword123'},
    )
    assert cust_admin_login.status_code == 403

    # 9. Create admin directly in DB (simulating create_admin.py) & test admin login + access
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

    # 10. Logout invalidates token on backend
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
