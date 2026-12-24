import uuid
from datetime import datetime, timedelta, timezone
import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, select

from app.core.config import Settings
from app.core.database import SessionLocal
from app.core.security import create_access_token, hash_password
from app.main import app
from app.models.catalog import Product
from app.models.order import Order, OrderItem
from app.models.otp import EmailOTPVerification
from app.models.user import User
from app.routers import account as account_router
from app.routers import auth as auth_router
from app.services import email_service, sheets_service
from app.services.otp_service import hash_otp_code, verify_otp_code

client = TestClient(app)


def test_otp_hmac_sha256_hashing_and_verification():
    cfg = Settings(otp_secret_key='unit-test-otp-secret')
    h1 = hash_otp_code('Alice@Example.com', '123456', settings=cfg)
    h2 = hash_otp_code('alice@example.com', '123456', settings=cfg)
    assert len(h1) == 64  # SHA-256 hex digest
    assert h1 == h2
    assert h1 != '123456'
    assert verify_otp_code('alice@example.com', '123456', h1, settings=cfg) is True
    assert verify_otp_code('alice@example.com', '654321', h1, settings=cfg) is False
    assert verify_otp_code('bob@example.com', '123456', h1, settings=cfg) is False


def test_otp_expiry_attempts_cooldown_replay_and_storage(monkeypatch):
    suffix = uuid.uuid4().hex[:8]
    email = f'otp_flow_{suffix}@example.com'
    sent_otps: list[str] = []

    def fake_send_otp(to_email, name, otp_code, expire_minutes=5, settings=None):
        sent_otps.append(otp_code)
        return True

    monkeypatch.setattr(auth_router, 'send_registration_otp_email', fake_send_otp)

    try:
        # Step 1: Request OTP
        res = client.post(
            '/api/v1/auth/register',
            json={'name': 'OTP Tester', 'email': email, 'password': 'ValidPassword123'},
        )
        assert res.status_code == 202
        assert len(sent_otps) == 1
        first_otp = sent_otps[0]
        assert first_otp not in res.text

        # Ensure DB stores hashed password and HMAC OTP hash (never plaintext)
        with SessionLocal() as db:
            rec = db.scalar(select(EmailOTPVerification).where(EmailOTPVerification.email == email))
            assert rec is not None
            assert rec.password_hash != 'ValidPassword123'
            assert rec.otp_hash != first_otp
            assert len(rec.otp_hash) == 64
            assert db.scalar(select(User).where(User.email == email)) is None

        # Resend cooldown enforced (429 within 60s)
        resend_early = client.post('/api/v1/auth/register/resend-otp', json={'email': email})
        assert resend_early.status_code == 429

        # Wrong OTP attempts increment until max 5 locks verification (429)
        wrong_code = '000000' if first_otp != '000000' else '999999'
        for i in range(4):
            bad = client.post('/api/v1/auth/register/verify-otp', json={'email': email, 'otp': wrong_code})
            assert bad.status_code == 400
        fifth = client.post('/api/v1/auth/register/verify-otp', json={'email': email, 'otp': wrong_code})
        assert fifth.status_code == 429

        # Even correct OTP fails once max attempts reached
        locked = client.post('/api/v1/auth/register/verify-otp', json={'email': email, 'otp': first_otp})
        assert locked.status_code == 429

        # Simulate cooldown passed -> resend generates new OTP & resets attempts
        with SessionLocal() as db:
            rec = db.scalar(select(EmailOTPVerification).where(EmailOTPVerification.email == email))
            rec.last_sent_at = datetime.now(timezone.utc) - timedelta(seconds=65)
            db.commit()

        resend_ok = client.post('/api/v1/auth/register/resend-otp', json={'email': email})
        assert resend_ok.status_code == 200
        assert len(sent_otps) == 2
        second_otp = sent_otps[1]

        # Simulate expired OTP -> rejected (400) and row cleaned up
        with SessionLocal() as db:
            rec = db.scalar(select(EmailOTPVerification).where(EmailOTPVerification.email == email))
            rec.expires_at = datetime.now(timezone.utc) - timedelta(seconds=10)
            db.commit()

        expired = client.post('/api/v1/auth/register/verify-otp', json={'email': email, 'otp': second_otp})
        assert expired.status_code == 400
        assert 'expired' in expired.json()['detail'].lower()
        with SessionLocal() as db:
            assert db.scalar(select(EmailOTPVerification).where(EmailOTPVerification.email == email)) is None

        # Re-register to get a fresh valid OTP record
        re_reg = client.post(
            '/api/v1/auth/register',
            json={'name': 'OTP Tester', 'email': email, 'password': 'ValidPassword123'},
        )
        assert re_reg.status_code == 202
        third_otp = sent_otps[-1]

        ok = client.post('/api/v1/auth/register/verify-otp', json={'email': email, 'otp': third_otp})
        assert ok.status_code == 201
        assert ok.json()['user']['email'] == email

        # Pending OTP row MUST be deleted after successful verification
        with SessionLocal() as db:
            assert db.scalar(select(EmailOTPVerification).where(EmailOTPVerification.email == email)) is None

        # Replay of used OTP blocked (409 because user exists)
        replay = client.post('/api/v1/auth/register/verify-otp', json={'email': email, 'otp': third_otp})
        assert replay.status_code in (400, 409)
    finally:
        with SessionLocal() as db:
            db.execute(delete(EmailOTPVerification).where(EmailOTPVerification.email == email))
            db.execute(delete(User).where(User.email == email))
            db.commit()


def test_email_service_brevo_dispatch_and_errors(monkeypatch):
    sent_requests: list[tuple[str, dict, dict]] = []

    class FakeBrevoClient:
        def __init__(self, timeout=15.0):
            self.timeout = timeout

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, json=None, headers=None):
            sent_requests.append((url, json, headers))
            return httpx.Response(201, json={'messageId': '<msg_test_123@brevo>'})

    monkeypatch.setattr(email_service.httpx, 'Client', FakeBrevoClient)

    cfg = Settings(
        brevo_api_key='xkeysib-test-fake-key-000',
        brevo_from_email='admim.nuvee@gmail.com',
        brevo_from_name='NUVEE',
        admin_notification_email='admin@nuvee.test',
    )

    assert email_service.send_registration_otp_email('cust@test.com', 'Aria', '482910', settings=cfg) is True
    assert len(sent_requests) == 1
    assert sent_requests[0][0] == 'https://api.brevo.com/v3/smtp/email'
    assert sent_requests[0][2]['api-key'] == 'xkeysib-test-fake-key-000'
    assert sent_requests[0][2]['Content-Type'] == 'application/json'
    assert sent_requests[0][1]['sender'] == {'name': 'NUVEE', 'email': 'admim.nuvee@gmail.com'}
    assert sent_requests[0][1]['to'] == [{'email': 'cust@test.com'}]
    assert '482910' in sent_requests[0][1]['textContent']
    assert '482910' in sent_requests[0][1]['htmlContent']

    sample_order = {
        'order_number': 'NUV-2026-1234',
        'customer_name': 'Aria',
        'customer_email': 'cust@test.com',
        'status': 'Confirmed',
        'payment_method': 'Cash on Delivery',
        'subtotal': 265.0,
        'discount_amount': 0.0,
        'shipping_fee': 0.0,
        'total': 265.0,
        'items': [{'product_name': 'Sienna Suede Loafer', 'color_name': 'Chestnut', 'size': '8', 'quantity': 1, 'unit_price': 265.0}],
        'shipping_address': {'full_name': 'Aria', 'phone': '555-0100', 'street': '10 Mercer St', 'city': 'NYC', 'state': 'NY', 'postal_code': '10012', 'country': 'USA'},
    }
    assert email_service.send_order_confirmation_email(sample_order, settings=cfg) is True
    assert email_service.send_admin_order_notification_email(sample_order, settings=cfg) is True
    assert len(sent_requests) == 3
    assert sent_requests[1][1]['to'] == [{'email': 'cust@test.com'}]
    assert sent_requests[2][1]['to'] == [{'email': 'admin@nuvee.test'}]

    # Unconfigured Brevo returns False safely without calling network
    empty_cfg = Settings(brevo_api_key='', brevo_from_email='')
    assert email_service.send_registration_otp_email('cust@test.com', 'Aria', '482910', settings=empty_cfg) is False

    # 401 auth failure raises EmailDeliveryError without exposing API key
    class AuthFailClient:
        def __init__(self, timeout=15.0):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, json=None, headers=None):
            return httpx.Response(401, json={'message': 'Key not found'})

    monkeypatch.setattr(email_service.httpx, 'Client', AuthFailClient)
    with pytest.raises(email_service.EmailDeliveryError) as exc_auth:
        email_service.send_registration_otp_email('cust@test.com', 'Aria', '482910', settings=cfg)
    assert '401' in str(exc_auth.value)
    assert 'xkeysib-test-fake-key-000' not in str(exc_auth.value)

    # 500 server error raises EmailDeliveryError
    class ServerErrClient:
        def __init__(self, timeout=15.0):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, json=None, headers=None):
            return httpx.Response(500, json={'message': 'Internal error'})

    monkeypatch.setattr(email_service.httpx, 'Client', ServerErrClient)
    with pytest.raises(email_service.EmailDeliveryError) as exc_500:
        email_service.send_registration_otp_email('cust@test.com', 'Aria', '482910', settings=cfg)
    assert '500' in str(exc_500.value)

    # Timeout raises EmailDeliveryError
    class TimeoutClient:
        def __init__(self, timeout=15.0):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, json=None, headers=None):
            raise httpx.ReadTimeout('timed out')

    monkeypatch.setattr(email_service.httpx, 'Client', TimeoutClient)
    with pytest.raises(email_service.EmailDeliveryError):
        email_service.send_registration_otp_email('cust@test.com', 'Aria', '482910', settings=cfg)


def test_google_sheets_service_payload_dedupe_and_failure_safety(monkeypatch):
    seen_order_ids: set[str] = set()
    captured = []

    class FakeClient:
        def __init__(self, timeout=15.0, follow_redirects=True):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, json=None, headers=None):
            captured.append((url, json))
            if json['order_id'] in seen_order_ids:
                return httpx.Response(200, json={'ok': True, 'duplicate': True})
            seen_order_ids.add(json['order_id'])
            return httpx.Response(200, json={'ok': True, 'duplicate': False})

    monkeypatch.setattr(sheets_service.httpx, 'Client', FakeClient)

    cfg = Settings(
        google_sheets_webhook_url='https://script.google.com/macros/s/demo/exec',
        google_sheets_shared_secret='sheet-secret-123',
    )
    order_data = {
        'order_number': 'NUV-2026-9999',
        'customer_name': 'Aria',
        'customer_email': 'aria@test.com',
        'status': 'Confirmed',
        'total': 320.0,
        'created_at': '2026-12-23T12:00:00Z',
        'items': [{'product_name': 'Celeste Mule', 'color_name': 'Cream', 'size': '7', 'quantity': 1}],
        'shipping_address': {'phone': '555-0199'},
    }

    assert sheets_service.record_order_in_google_sheets(order_data, settings=cfg) is True
    assert sheets_service.record_order_in_google_sheets(order_data, settings=cfg) is True
    assert captured[0][1]['secret'] == 'sheet-secret-123'
    assert captured[0][1]['order_id'] == 'NUV-2026-9999'

    # Failure handling: returns False without raising
    class BrokenClient:
        def __init__(self, timeout=15.0, follow_redirects=True):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, json=None, headers=None):
            raise httpx.ConnectError('Network unreachable')

    monkeypatch.setattr(sheets_service.httpx, 'Client', BrokenClient)
    assert sheets_service.record_order_in_google_sheets(order_data, settings=cfg) is False


def test_order_commits_even_when_email_and_sheets_fail(monkeypatch):
    suffix = uuid.uuid4().hex[:8]
    admin_email = f'notif_adm_{suffix}@example.com'
    cust_email = f'notif_cust_{suffix}@example.com'
    prod_id = None
    order_id = None

    def boom(*args, **kwargs):
        raise RuntimeError('Temporary integration outage')

    monkeypatch.setattr(account_router, 'send_order_confirmation_email', boom)
    monkeypatch.setattr(account_router, 'send_admin_order_notification_email', boom)
    monkeypatch.setattr(account_router, 'record_order_in_google_sheets', boom)

    with SessionLocal() as db:
        admin = User(name='Adm', email=admin_email, password_hash=hash_password('AdminPass123!'), role='admin', is_active=True)
        cust = User(name='Cust', email=cust_email, password_hash=hash_password('CustPass123!'), role='customer', is_active=True)
        db.add_all([admin, cust])
        db.commit()
        db.refresh(admin)
        db.refresh(cust)
        admin_hdr = {'Authorization': f'Bearer {create_access_token(str(admin.id), "admin")}'}
        cust_hdr = {'Authorization': f'Bearer {create_access_token(str(cust.id), "customer")}'}

    try:
        prod = client.post(
            '/api/v1/admin/products',
            headers=admin_hdr,
            json={
                'name': f'Resilient Shoe {suffix}',
                'sku': f'RES-{suffix.upper()}',
                'segment': 'Men',
                'category': 'Formal Shoes',
                'description': 'Verifies order commits safely even if email/sheets fail.',
                'price': 200,
                'is_available': True,
            },
        ).json()
        prod_id = prod['id']

        color_id = client.post(
            f'/api/v1/admin/products/{prod_id}/colors',
            headers=admin_hdr,
            json={'name': 'Espresso', 'hex': '#4D1315', 'sizes': ['9'], 'default_stock': 2},
        ).json()['colors'][0]['id']

        png = (
            b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01'
            b'\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc```\x00\x00'
            b'\x00\x04\x00\x01\xf6\x178U\x00\x00\x00\x00IEND\xaeB`\x82'
        )
        up = client.post(
            f'/api/v1/admin/colors/{color_id}/images',
            headers=admin_hdr,
            files=[('files', ('side.png', png, 'image/png'))],
        )
        assert up.status_code == 201
        img_id = up.json()['colors'][0]['image_items'][0]['id']

        ord_res = client.post(
            '/api/v1/orders',
            headers=cust_hdr,
            json={
                'items': [{'product_id': prod_id, 'size': '9', 'color_name': 'Espresso', 'quantity': 1}],
                'shipping_address': {
                    'full_name': 'Cust',
                    'phone': '+1 555 0101',
                    'street': '10 Mercer St',
                    'city': 'New York',
                    'state': 'NY',
                    'postal_code': '10012',
                    'country': 'United States',
                },
                'payment_method': 'Cash on Delivery',
            },
        )
        assert ord_res.status_code == 201, ord_res.text
        order_id = ord_res.json()['id']

        client.delete(f'/api/v1/admin/images/{img_id}', headers=admin_hdr)
    finally:
        with SessionLocal() as db:
            if order_id:
                db.execute(delete(OrderItem).where(OrderItem.order_id == uuid.UUID(order_id)))
                db.execute(delete(Order).where(Order.id == uuid.UUID(order_id)))
            if prod_id:
                db.execute(delete(Product).where(Product.id == uuid.UUID(prod_id)))
            db.execute(delete(User).where(User.email.in_([admin_email, cust_email])))
            db.commit()


def test_google_sheets_status_sync_updates_existing_row_and_handles_failures(monkeypatch):
    from app.routers import admin_operations as admin_ops

    # Simulate an in-memory Google Sheet keyed by Order ID
    rows: dict[str, dict] = {
        'NUV-2026-SYNC': {'customer': 'Aria', 'status': 'Processing'},
    }
    captured_payloads: list[dict] = []

    class FakeClient:
        def __init__(self, timeout=15.0, follow_redirects=True):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, json=None, headers=None):
            captured_payloads.append(json)
            if json.get('action') == 'update_status':
                oid = json['order_id']
                if oid not in rows:
                    return httpx.Response(200, json={'ok': False, 'error': 'Order ID not found.'})
                rows[oid]['status'] = json['order_status']
                return httpx.Response(200, json={'ok': True, 'updated': True, 'order_id': oid, 'order_status': json['order_status']})
            return httpx.Response(200, json={'ok': True, 'duplicate': False})

    monkeypatch.setattr(sheets_service.httpx, 'Client', FakeClient)
    cfg = Settings(
        google_sheets_webhook_url='https://script.google.com/macros/s/demo/exec',
        google_sheets_shared_secret='sheet-secret-123',
    )

    # 1. Cancelled status updates existing row (no duplicate row created)
    assert sheets_service.update_order_status_in_google_sheets('NUV-2026-SYNC', 'Cancelled', settings=cfg) is True
    assert len(rows) == 1
    assert rows['NUV-2026-SYNC']['status'] == 'Cancelled'
    assert rows['NUV-2026-SYNC']['customer'] == 'Aria'
    assert captured_payloads[-1]['action'] == 'update_status'
    assert captured_payloads[-1]['order_id'] == 'NUV-2026-SYNC'
    assert captured_payloads[-1]['order_status'] == 'Cancelled'

    # 2. Delivered status updates existing row (no duplicate row created)
    assert sheets_service.update_order_status_in_google_sheets('NUV-2026-SYNC', 'Delivered', settings=cfg) is True
    assert len(rows) == 1
    assert rows['NUV-2026-SYNC']['status'] == 'Delivered'

    # 3. Missing Order ID or invalid status returns False without raising
    assert sheets_service.update_order_status_in_google_sheets('NUV-DOES-NOT-EXIST', 'Delivered', settings=cfg) is False
    assert sheets_service.update_order_status_in_google_sheets('NUV-2026-SYNC', 'InvalidStatus', settings=cfg) is False

    # 4. Network error returns False safely without raising
    class BrokenClient:
        def __init__(self, timeout=15.0, follow_redirects=True):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, json=None, headers=None):
            raise httpx.ConnectError('Sheets unreachable')

    monkeypatch.setattr(sheets_service.httpx, 'Client', BrokenClient)
    assert sheets_service.update_order_status_in_google_sheets('NUV-2026-SYNC', 'Shipped', settings=cfg) is False

    # 5. Admin router triggers sync once on genuine change and preserves DB update if Sheets raises
    sheet_calls: list[tuple[str, str]] = []
    monkeypatch.setattr(account_router, 'send_order_confirmation_email', lambda o: True)
    monkeypatch.setattr(account_router, 'send_admin_order_notification_email', lambda o: True)
    monkeypatch.setattr(account_router, 'record_order_in_google_sheets', lambda o: True)
    monkeypatch.setattr(admin_ops, 'send_order_shipped_email', lambda o: True)
    monkeypatch.setattr(admin_ops, 'send_order_delivered_email', lambda o: True)
    monkeypatch.setattr(
        admin_ops,
        'update_order_status_in_google_sheets',
        lambda oid, st: sheet_calls.append((oid, st)) or True,
    )

    suffix = uuid.uuid4().hex[:8]
    admin_email = f'sh_adm_{suffix}@example.com'
    cust_email = f'sh_cust_{suffix}@example.com'
    prod_id = None
    order_id = None

    with SessionLocal() as db:
        admin = User(name='Adm', email=admin_email, password_hash=hash_password('AdminPass123!'), role='admin', is_active=True)
        cust = User(name='Cust', email=cust_email, password_hash=hash_password('CustPass123!'), role='customer', is_active=True)
        db.add_all([admin, cust])
        db.commit()
        db.refresh(admin)
        db.refresh(cust)
        admin_hdr = {'Authorization': f'Bearer {create_access_token(str(admin.id), "admin")}'}
        cust_hdr = {'Authorization': f'Bearer {create_access_token(str(cust.id), "customer")}'}

    try:
        prod = client.post(
            '/api/v1/admin/products',
            headers=admin_hdr,
            json={
                'name': f'Sync Shoe {suffix}',
                'sku': f'SYN-{suffix.upper()}',
                'segment': 'Men',
                'category': 'Formal Shoes',
                'description': 'Tests Google Sheets status synchronization.',
                'price': 190,
                'is_available': True,
            },
        ).json()
        prod_id = prod['id']

        color_id = client.post(
            f'/api/v1/admin/products/{prod_id}/colors',
            headers=admin_hdr,
            json={'name': 'Espresso', 'hex': '#4D1315', 'sizes': ['9'], 'default_stock': 3},
        ).json()['colors'][0]['id']

        png = (
            b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01'
            b'\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc```\x00\x00'
            b'\x00\x04\x00\x01\xf6\x178U\x00\x00\x00\x00IEND\xaeB`\x82'
        )
        img_id = client.post(
            f'/api/v1/admin/colors/{color_id}/images',
            headers=admin_hdr,
            files=[('files', ('side.png', png, 'image/png'))],
        ).json()['colors'][0]['image_items'][0]['id']

        ord_res = client.post(
            '/api/v1/orders',
            headers=cust_hdr,
            json={
                'items': [{'product_id': prod_id, 'size': '9', 'color_name': 'Espresso', 'quantity': 1}],
                'shipping_address': {
                    'full_name': 'Cust',
                    'phone': '+1 555 0101',
                    'street': '10 Mercer St',
                    'city': 'New York',
                    'state': 'NY',
                    'postal_code': '10012',
                    'country': 'United States',
                },
                'payment_method': 'Cash on Delivery',
            },
        )
        assert ord_res.status_code == 201
        order_id = ord_res.json()['id']
        order_num = ord_res.json()['order_number']

        # Processing -> Cancelled syncs once; repeating Cancelled does NOT re-sync
        assert client.patch(f'/api/v1/admin/orders/{order_id}/status', headers=admin_hdr, json={'status': 'Processing'}).status_code == 200
        assert client.patch(f'/api/v1/admin/orders/{order_id}/status', headers=admin_hdr, json={'status': 'Cancelled'}).status_code == 200
        assert client.patch(f'/api/v1/admin/orders/{order_id}/status', headers=admin_hdr, json={'status': 'Cancelled'}).status_code == 200
        assert sheet_calls == [(order_num, 'Processing'), (order_num, 'Cancelled')]

        # Sheets outage must NOT undo DB status update
        def sheets_boom(oid, st):
            raise RuntimeError('Sheets outage')

        monkeypatch.setattr(admin_ops, 'update_order_status_in_google_sheets', sheets_boom)
        r_deliv = client.patch(f'/api/v1/admin/orders/{order_id}/status', headers=admin_hdr, json={'status': 'Delivered'})
        assert r_deliv.status_code == 200
        assert r_deliv.json()['status'] == 'Delivered'

        client.delete(f'/api/v1/admin/images/{img_id}', headers=admin_hdr)
    finally:
        with SessionLocal() as db:
            if order_id:
                db.execute(delete(OrderItem).where(OrderItem.order_id == uuid.UUID(order_id)))
                db.execute(delete(Order).where(Order.id == uuid.UUID(order_id)))
            if prod_id:
                db.execute(delete(Product).where(Product.id == uuid.UUID(prod_id)))
            db.execute(delete(User).where(User.email.in_([admin_email, cust_email])))
            db.commit()


def test_html_email_escaping(monkeypatch):
    sent_payloads = []

    class FakeBrevoClient:
        def __init__(self, timeout=15.0):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, json=None, headers=None):
            sent_payloads.append(json)
            return httpx.Response(201, json={'messageId': 'esc_1'})

    monkeypatch.setattr(email_service.httpx, 'Client', FakeBrevoClient)
    cfg = Settings(
        brevo_api_key='xkeysib-test-fake-key-000',
        brevo_from_email='admim.nuvee@gmail.com',
        brevo_from_name='NUVEE',
    )

    email_service.send_registration_otp_email('xss@test.com', '<script>alert(1)</script>', '123456', settings=cfg)
    otp_html = sent_payloads[0]['htmlContent']
    assert '<script>' not in otp_html
    assert '&lt;script&gt;alert(1)&lt;/script&gt;' in otp_html

    xss_order = {
        'order_number': 'NUV-2026-XSS',
        'customer_name': '<b>Aria</b>',
        'customer_email': 'xss@test.com',
        'status': 'Confirmed',
        'payment_method': 'Cash on Delivery',
        'subtotal': 100.0,
        'discount_amount': 0.0,
        'shipping_fee': 0.0,
        'total': 100.0,
        'items': [{'product_name': '<img src=x>', 'color_name': '<i>Red</i>', 'size': '<u>8</u>', 'quantity': 1, 'unit_price': 100.0}],
        'shipping_address': {'full_name': 'Aria', 'phone': '555', 'street': '<script>bad</script>', 'city': 'NYC', 'state': 'NY', 'postal_code': '10012', 'country': 'USA'},
    }
    email_service.send_order_confirmation_email(xss_order, settings=cfg)
    ord_html = sent_payloads[1]['htmlContent']
    assert '<script>' not in ord_html
    assert '<img src=x>' not in ord_html
    assert '&lt;img src=x&gt;' in ord_html
    assert '&lt;b&gt;Aria&lt;/b&gt;' in ord_html
    assert '&lt;i&gt;Red&lt;/i&gt;' in ord_html
    assert '&lt;u&gt;8&lt;/u&gt;' in ord_html


def test_smtp_unconfigured_or_failed_returns_503_without_cooldown(monkeypatch):
    suffix = uuid.uuid4().hex[:8]
    email = f'smtp_503_{suffix}@example.com'

    # Unconfigured SMTP (returns False) -> 503, no pending row / cooldown created
    monkeypatch.setattr(auth_router, 'send_registration_otp_email', lambda **kw: False)
    try:
        r1 = client.post(
            '/api/v1/auth/register',
            json={'name': 'SMTP Test', 'email': email, 'password': 'ValidPassword123'},
        )
        assert r1.status_code == 503
        with SessionLocal() as db:
            assert db.scalar(select(EmailOTPVerification).where(EmailOTPVerification.email == email)) is None

        # Retry immediately after unconfigured failure succeeds once Resend works (no cooldown consumed)
        monkeypatch.setattr(auth_router, 'send_registration_otp_email', lambda **kw: True)
        r2 = client.post(
            '/api/v1/auth/register',
            json={'name': 'SMTP Test', 'email': email, 'password': 'ValidPassword123'},
        )
        assert r2.status_code == 202

        # Expire cooldown, then simulate Resend raising EmailDeliveryError on resend -> 503
        with SessionLocal() as db:
            rec = db.scalar(select(EmailOTPVerification).where(EmailOTPVerification.email == email))
            rec.last_sent_at = datetime.now(timezone.utc) - timedelta(seconds=65)
            db.commit()

        def raise_delivery_error(**kw):
            raise email_service.EmailDeliveryError('Email service returned HTTP 500.')

        monkeypatch.setattr(auth_router, 'send_registration_otp_email', raise_delivery_error)
        r3 = client.post('/api/v1/auth/register/resend-otp', json={'email': email})
        assert r3.status_code == 503

        # Retry resend immediately once SMTP works -> 200 (cooldown was NOT consumed by failed send)
        monkeypatch.setattr(auth_router, 'send_registration_otp_email', lambda **kw: True)
        r4 = client.post('/api/v1/auth/register/resend-otp', json={'email': email})
        assert r4.status_code == 200
    finally:
        with SessionLocal() as db:
            db.execute(delete(EmailOTPVerification).where(EmailOTPVerification.email == email))
            db.execute(delete(User).where(User.email == email))
            db.commit()


def test_google_sheets_rejects_ok_false_and_non_json_even_on_http_200(monkeypatch):
    cfg = Settings(
        google_sheets_webhook_url='https://script.google.com/macros/s/demo/exec',
        google_sheets_shared_secret='sheet-secret-123',
    )
    order_data = {'order_number': 'NUV-2026-ERR', 'items': [], 'shipping_address': {}}

    class RejectClient:
        def __init__(self, timeout=15.0, follow_redirects=True):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, json=None, headers=None):
            return httpx.Response(200, json={'ok': False, 'error': 'Unauthorized.'})

    monkeypatch.setattr(sheets_service.httpx, 'Client', RejectClient)
    assert sheets_service.record_order_in_google_sheets(order_data, settings=cfg) is False

    class NonJsonClient:
        def __init__(self, timeout=15.0, follow_redirects=True):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, json=None, headers=None):
            return httpx.Response(200, text='<html>error</html>')

    monkeypatch.setattr(sheets_service.httpx, 'Client', NonJsonClient)
    assert sheets_service.record_order_in_google_sheets(order_data, settings=cfg) is False


def test_register_integrity_error_returns_409(monkeypatch):
    from sqlalchemy.exc import IntegrityError

    suffix = uuid.uuid4().hex[:8]
    email = f'race_{suffix}@example.com'
    monkeypatch.setattr(auth_router, 'send_registration_otp_email', lambda **kw: True)

    orig_commit = SessionLocal().__class__.commit

    def fail_once(self):
        raise IntegrityError('INSERT', {}, Exception('duplicate key'))

    monkeypatch.setattr(SessionLocal().__class__, 'commit', fail_once)
    try:
        res = client.post(
            '/api/v1/auth/register',
            json={'name': 'Race Tester', 'email': email, 'password': 'ValidPassword123'},
        )
        assert res.status_code == 409
    finally:
        monkeypatch.setattr(SessionLocal().__class__, 'commit', orig_commit)


def test_order_lifecycle_email_templates_and_escaping(monkeypatch):
    sent_payloads = []

    class FakeBrevoClient:
        def __init__(self, timeout=15.0):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, json=None, headers=None):
            sent_payloads.append(json)
            return httpx.Response(201, json={'messageId': 'life_1'})

    monkeypatch.setattr(email_service.httpx, 'Client', FakeBrevoClient)
    cfg = Settings(
        brevo_api_key='xkeysib-test-fake-key-000',
        brevo_from_email='admim.nuvee@gmail.com',
        brevo_from_name='NUVEE',
    )

    order_data = {
        'order_number': 'NUV-2026-LIFE',
        'customer_name': 'Aria',
        'customer_email': 'aria@test.com',
        'status': 'Confirmed',
        'payment_method': 'Cash on Delivery',
        'created_at': '2026-12-23T12:30:00Z',
        'subtotal': 265.0,
        'discount_amount': 0.0,
        'shipping_fee': 0.0,
        'total': 265.0,
        'tracking_code': 'NUVTRK-123456',
        'tracking_url': 'https://track.example.com/NUVTRK-123456',
        'items': [{'product_name': 'Sienna Loafer', 'color_name': 'Chestnut', 'size': '8', 'quantity': 1, 'unit_price': 265.0}],
        'shipping_address': {'full_name': 'Aria', 'phone': '555-0100', 'street': '10 Mercer St', 'city': 'NYC', 'state': 'NY', 'postal_code': '10012', 'country': 'USA'},
    }

    assert email_service.send_order_confirmation_email(order_data, settings=cfg) is True
    assert email_service.send_order_shipped_email(order_data, settings=cfg) is True
    assert email_service.send_order_delivered_email(order_data, settings=cfg) is True
    assert len(sent_payloads) == 3

    conf_html = sent_payloads[0]['htmlContent']
    ship_html = sent_payloads[1]['htmlContent']
    deliv_html = sent_payloads[2]['htmlContent']

    # Confirmation includes order ID, date, total, brand palette
    assert 'NUV-2026-LIFE' in conf_html
    assert '2026-12-23T12:30:00Z' in conf_html
    assert '#300008' in conf_html and '#F5E8D0' in conf_html
    # Shipped includes tracking number & tracking link
    assert 'NUVTRK-123456' in ship_html
    assert 'https://track.example.com/NUVTRK-123456' in ship_html
    assert 'Order Shipped' in ship_html
    # Delivered includes confirmation message
    assert 'Order Delivered' in deliv_html
    assert 'Delivered' in deliv_html


def test_order_confirmation_line_item_subtotals(monkeypatch):
    sent_payloads = []

    class FakeBrevoClient:
        def __init__(self, timeout=15.0):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, json=None, headers=None):
            sent_payloads.append(json)
            return httpx.Response(201, json={'messageId': 'subt_1'})

    monkeypatch.setattr(email_service.httpx, 'Client', FakeBrevoClient)
    cfg = Settings(
        brevo_api_key='xkeysib-test-fake-key-000',
        brevo_from_email='admim.nuvee@gmail.com',
        brevo_from_name='NUVEE',
    )

    order_data = {
        'order_number': 'NUV-2026-SUBT',
        'customer_name': 'Aria',
        'customer_email': 'aria@test.com',
        'status': 'Confirmed',
        'payment_method': 'Cash on Delivery',
        'created_at': '2026-12-24T11:15:00Z',
        'subtotal': 1180.0,
        'discount_amount': 0.0,
        'shipping_fee': 0.0,
        'total': 1180.0,
        'items': [
            {'product_name': 'Lumina Strappy Sandal', 'color_name': 'Cream', 'size': '6', 'quantity': 2, 'unit_price': 185.0},
            {'product_name': 'Margot Nappa Ballerina', 'color_name': 'Crimson', 'size': '5', 'quantity': 4, 'unit_price': 202.5},
        ],
        'shipping_address': {'full_name': 'Aria', 'phone': '555-0100', 'street': '10 Mercer St', 'city': 'NYC', 'state': 'NY', 'postal_code': '10012', 'country': 'USA'},
    }

    assert email_service.send_order_confirmation_email(order_data, settings=cfg) is True
    plain = sent_payloads[0]['textContent']
    html_out = sent_payloads[0]['htmlContent']

    # Plain-text line-item calculations & grand total
    assert '$185.00 × 2 = $370.00' in plain
    assert '$202.50 × 4 = $810.00' in plain
    assert 'Grand Total: $1,180.00' in plain

    # HTML line-item calculations, subtotals & grand total
    assert '$185.00 &times; 2' in html_out
    assert '$370.00' in html_out
    assert '$202.50 &times; 4' in html_out
    assert '$810.00' in html_out
    assert 'Grand Total' in html_out
    assert '$1,180.00' in html_out


def test_admin_order_status_emails_deduped_and_failure_safe(monkeypatch):
    from app.routers import admin_operations as admin_ops

    events: list[tuple[str, str]] = []
    monkeypatch.setattr(account_router, 'send_order_confirmation_email', lambda o: events.append(('confirmed', o['order_number'])) or True)
    monkeypatch.setattr(account_router, 'send_admin_order_notification_email', lambda o: True)
    monkeypatch.setattr(account_router, 'record_order_in_google_sheets', lambda o: True)
    monkeypatch.setattr(admin_ops, 'send_order_shipped_email', lambda o: events.append(('shipped', o['order_number'])) or True)
    monkeypatch.setattr(admin_ops, 'send_order_delivered_email', lambda o: events.append(('delivered', o['order_number'])) or True)

    suffix = uuid.uuid4().hex[:8]
    admin_email = f'st_adm_{suffix}@example.com'
    cust_email = f'st_cust_{suffix}@example.com'
    prod_id = None
    order_id = None

    with SessionLocal() as db:
        admin = User(name='Adm', email=admin_email, password_hash=hash_password('AdminPass123!'), role='admin', is_active=True)
        cust = User(name='Cust', email=cust_email, password_hash=hash_password('CustPass123!'), role='customer', is_active=True)
        db.add_all([admin, cust])
        db.commit()
        db.refresh(admin)
        db.refresh(cust)
        admin_hdr = {'Authorization': f'Bearer {create_access_token(str(admin.id), "admin")}'}
        cust_hdr = {'Authorization': f'Bearer {create_access_token(str(cust.id), "customer")}'}

    try:
        prod = client.post(
            '/api/v1/admin/products',
            headers=admin_hdr,
            json={
                'name': f'Status Shoe {suffix}',
                'sku': f'STS-{suffix.upper()}',
                'segment': 'Men',
                'category': 'Formal Shoes',
                'description': 'Tests order lifecycle status email notifications.',
                'price': 210,
                'is_available': True,
            },
        ).json()
        prod_id = prod['id']

        color_id = client.post(
            f'/api/v1/admin/products/{prod_id}/colors',
            headers=admin_hdr,
            json={'name': 'Espresso', 'hex': '#4D1315', 'sizes': ['9'], 'default_stock': 3},
        ).json()['colors'][0]['id']

        png = (
            b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01'
            b'\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc```\x00\x00'
            b'\x00\x04\x00\x01\xf6\x178U\x00\x00\x00\x00IEND\xaeB`\x82'
        )
        img_id = client.post(
            f'/api/v1/admin/colors/{color_id}/images',
            headers=admin_hdr,
            files=[('files', ('side.png', png, 'image/png'))],
        ).json()['colors'][0]['image_items'][0]['id']

        ord_res = client.post(
            '/api/v1/orders',
            headers=cust_hdr,
            json={
                'items': [{'product_id': prod_id, 'size': '9', 'color_name': 'Espresso', 'quantity': 1}],
                'shipping_address': {
                    'full_name': 'Cust',
                    'phone': '+1 555 0101',
                    'street': '10 Mercer St',
                    'city': 'New York',
                    'state': 'NY',
                    'postal_code': '10012',
                    'country': 'United States',
                },
                'payment_method': 'Cash on Delivery',
            },
        )
        assert ord_res.status_code == 201
        order_id = ord_res.json()['id']
        order_num = ord_res.json()['order_number']
        assert events == [('confirmed', order_num)]

        # Confirmed -> Shipped sends shipped email once
        r1 = client.patch(f'/api/v1/admin/orders/{order_id}/status', headers=admin_hdr, json={'status': 'Shipped'})
        assert r1.status_code == 200
        # Saving Shipped -> Shipped again does NOT send duplicate email
        r2 = client.patch(f'/api/v1/admin/orders/{order_id}/status', headers=admin_hdr, json={'status': 'Shipped'})
        assert r2.status_code == 200
        assert events == [('confirmed', order_num), ('shipped', order_num)]

        # SMTP failure on Shipped -> Delivered still commits status & returns 200
        def smtp_boom(o):
            raise RuntimeError('SMTP outage')

        monkeypatch.setattr(admin_ops, 'send_order_delivered_email', smtp_boom)
        r3 = client.patch(f'/api/v1/admin/orders/{order_id}/status', headers=admin_hdr, json={'status': 'Delivered'})
        assert r3.status_code == 200
        assert r3.json()['status'] == 'Delivered'

        # Saving Delivered -> Delivered again does NOT trigger email
        called_again = []
        monkeypatch.setattr(admin_ops, 'send_order_delivered_email', lambda o: called_again.append(o) or True)
        r4 = client.patch(f'/api/v1/admin/orders/{order_id}/status', headers=admin_hdr, json={'status': 'Delivered'})
        assert r4.status_code == 200
        assert called_again == []

        client.delete(f'/api/v1/admin/images/{img_id}', headers=admin_hdr)
    finally:
        with SessionLocal() as db:
            if order_id:
                db.execute(delete(OrderItem).where(OrderItem.order_id == uuid.UUID(order_id)))
                db.execute(delete(Order).where(Order.id == uuid.UUID(order_id)))
            if prod_id:
                db.execute(delete(Product).where(Product.id == uuid.UUID(prod_id)))
            db.execute(delete(User).where(User.email.in_([admin_email, cust_email])))
            db.commit()


def test_google_sheets_status_sync_updates_existing_row_and_handles_failures(monkeypatch):
    from app.routers import admin_operations as admin_ops

    # Simulate an in-memory Google Sheet keyed by Order ID
    rows: dict[str, dict] = {
        'NUV-2026-SYNC': {'customer': 'Aria', 'status': 'Processing'},
    }
    captured_payloads: list[dict] = []

    class FakeClient:
        def __init__(self, timeout=15.0, follow_redirects=True):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, json=None, headers=None):
            captured_payloads.append(json)
            if json.get('action') == 'update_status':
                oid = json['order_id']
                if oid not in rows:
                    return httpx.Response(200, json={'ok': False, 'error': 'Order ID not found.'})
                rows[oid]['status'] = json['order_status']
                return httpx.Response(200, json={'ok': True, 'updated': True, 'order_id': oid, 'order_status': json['order_status']})
            return httpx.Response(200, json={'ok': True, 'duplicate': False})

    monkeypatch.setattr(sheets_service.httpx, 'Client', FakeClient)
    cfg = Settings(
        google_sheets_webhook_url='https://script.google.com/macros/s/demo/exec',
        google_sheets_shared_secret='sheet-secret-123',
    )

    # 1. Cancelled status updates existing row (no duplicate row created)
    assert sheets_service.update_order_status_in_google_sheets('NUV-2026-SYNC', 'Cancelled', settings=cfg) is True
    assert len(rows) == 1
    assert rows['NUV-2026-SYNC']['status'] == 'Cancelled'
    assert rows['NUV-2026-SYNC']['customer'] == 'Aria'
    assert captured_payloads[-1]['action'] == 'update_status'
    assert captured_payloads[-1]['order_id'] == 'NUV-2026-SYNC'
    assert captured_payloads[-1]['order_status'] == 'Cancelled'

    # 2. Delivered status updates existing row (no duplicate row created)
    assert sheets_service.update_order_status_in_google_sheets('NUV-2026-SYNC', 'Delivered', settings=cfg) is True
    assert len(rows) == 1
    assert rows['NUV-2026-SYNC']['status'] == 'Delivered'

    # 3. Missing Order ID or invalid status returns False without raising
    assert sheets_service.update_order_status_in_google_sheets('NUV-DOES-NOT-EXIST', 'Delivered', settings=cfg) is False
    assert sheets_service.update_order_status_in_google_sheets('NUV-2026-SYNC', 'InvalidStatus', settings=cfg) is False

    # 4. Network error returns False safely without raising
    class BrokenClient:
        def __init__(self, timeout=15.0, follow_redirects=True):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, json=None, headers=None):
            raise httpx.ConnectError('Sheets unreachable')

    monkeypatch.setattr(sheets_service.httpx, 'Client', BrokenClient)
    assert sheets_service.update_order_status_in_google_sheets('NUV-2026-SYNC', 'Shipped', settings=cfg) is False

    # 5. Admin router triggers sync once on genuine change and preserves DB update if Sheets raises
    sheet_calls: list[tuple[str, str]] = []
    monkeypatch.setattr(account_router, 'send_order_confirmation_email', lambda o: True)
    monkeypatch.setattr(account_router, 'send_admin_order_notification_email', lambda o: True)
    monkeypatch.setattr(account_router, 'record_order_in_google_sheets', lambda o: True)
    monkeypatch.setattr(admin_ops, 'send_order_shipped_email', lambda o: True)
    monkeypatch.setattr(admin_ops, 'send_order_delivered_email', lambda o: True)
    monkeypatch.setattr(
        admin_ops,
        'update_order_status_in_google_sheets',
        lambda oid, st: sheet_calls.append((oid, st)) or True,
    )

    suffix = uuid.uuid4().hex[:8]
    admin_email = f'sh_adm_{suffix}@example.com'
    cust_email = f'sh_cust_{suffix}@example.com'
    prod_id = None
    order_id = None

    with SessionLocal() as db:
        admin = User(name='Adm', email=admin_email, password_hash=hash_password('AdminPass123!'), role='admin', is_active=True)
        cust = User(name='Cust', email=cust_email, password_hash=hash_password('CustPass123!'), role='customer', is_active=True)
        db.add_all([admin, cust])
        db.commit()
        db.refresh(admin)
        db.refresh(cust)
        admin_hdr = {'Authorization': f'Bearer {create_access_token(str(admin.id), "admin")}'}
        cust_hdr = {'Authorization': f'Bearer {create_access_token(str(cust.id), "customer")}'}

    try:
        prod = client.post(
            '/api/v1/admin/products',
            headers=admin_hdr,
            json={
                'name': f'Sync Shoe {suffix}',
                'sku': f'SYN-{suffix.upper()}',
                'segment': 'Men',
                'category': 'Formal Shoes',
                'description': 'Tests Google Sheets status synchronization.',
                'price': 190,
                'is_available': True,
            },
        ).json()
        prod_id = prod['id']

        color_id = client.post(
            f'/api/v1/admin/products/{prod_id}/colors',
            headers=admin_hdr,
            json={'name': 'Espresso', 'hex': '#4D1315', 'sizes': ['9'], 'default_stock': 3},
        ).json()['colors'][0]['id']

        png = (
            b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01'
            b'\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc```\x00\x00'
            b'\x00\x04\x00\x01\xf6\x178U\x00\x00\x00\x00IEND\xaeB`\x82'
        )
        img_id = client.post(
            f'/api/v1/admin/colors/{color_id}/images',
            headers=admin_hdr,
            files=[('files', ('side.png', png, 'image/png'))],
        ).json()['colors'][0]['image_items'][0]['id']

        ord_res = client.post(
            '/api/v1/orders',
            headers=cust_hdr,
            json={
                'items': [{'product_id': prod_id, 'size': '9', 'color_name': 'Espresso', 'quantity': 1}],
                'shipping_address': {
                    'full_name': 'Cust',
                    'phone': '+1 555 0101',
                    'street': '10 Mercer St',
                    'city': 'New York',
                    'state': 'NY',
                    'postal_code': '10012',
                    'country': 'United States',
                },
                'payment_method': 'Cash on Delivery',
            },
        )
        assert ord_res.status_code == 201
        order_id = ord_res.json()['id']
        order_num = ord_res.json()['order_number']

        # Processing -> Cancelled syncs once; repeating Cancelled does NOT re-sync
        assert client.patch(f'/api/v1/admin/orders/{order_id}/status', headers=admin_hdr, json={'status': 'Processing'}).status_code == 200
        assert client.patch(f'/api/v1/admin/orders/{order_id}/status', headers=admin_hdr, json={'status': 'Cancelled'}).status_code == 200
        assert client.patch(f'/api/v1/admin/orders/{order_id}/status', headers=admin_hdr, json={'status': 'Cancelled'}).status_code == 200
        assert sheet_calls == [(order_num, 'Processing'), (order_num, 'Cancelled')]

        # Sheets outage must NOT undo DB status update
        def sheets_boom(oid, st):
            raise RuntimeError('Sheets outage')

        monkeypatch.setattr(admin_ops, 'update_order_status_in_google_sheets', sheets_boom)
        r_deliv = client.patch(f'/api/v1/admin/orders/{order_id}/status', headers=admin_hdr, json={'status': 'Delivered'})
        assert r_deliv.status_code == 200
        assert r_deliv.json()['status'] == 'Delivered'

        client.delete(f'/api/v1/admin/images/{img_id}', headers=admin_hdr)
    finally:
        with SessionLocal() as db:
            if order_id:
                db.execute(delete(OrderItem).where(OrderItem.order_id == uuid.UUID(order_id)))
                db.execute(delete(Order).where(Order.id == uuid.UUID(order_id)))
            if prod_id:
                db.execute(delete(Product).where(Product.id == uuid.UUID(prod_id)))
            db.execute(delete(User).where(User.email.in_([admin_email, cust_email])))
            db.commit()


def test_google_sheets_status_sync_updates_existing_row_and_handles_failures(monkeypatch):
    from app.routers import admin_operations as admin_ops

    # Simulate an in-memory Google Sheet keyed by Order ID
    rows: dict[str, dict] = {
        'NUV-2026-SYNC': {'customer': 'Aria', 'status': 'Processing'},
    }
    captured_payloads: list[dict] = []

    class FakeClient:
        def __init__(self, timeout=15.0, follow_redirects=True):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, json=None, headers=None):
            captured_payloads.append(json)
            if json.get('action') == 'update_status':
                oid = json['order_id']
                if oid not in rows:
                    return httpx.Response(200, json={'ok': False, 'error': 'Order ID not found.'})
                rows[oid]['status'] = json['order_status']
                return httpx.Response(200, json={'ok': True, 'updated': True, 'order_id': oid, 'order_status': json['order_status']})
            return httpx.Response(200, json={'ok': True, 'duplicate': False})

    monkeypatch.setattr(sheets_service.httpx, 'Client', FakeClient)
    cfg = Settings(
        google_sheets_webhook_url='https://script.google.com/macros/s/demo/exec',
        google_sheets_shared_secret='sheet-secret-123',
    )

    # 1. Cancelled status updates existing row (no duplicate row created)
    assert sheets_service.update_order_status_in_google_sheets('NUV-2026-SYNC', 'Cancelled', settings=cfg) is True
    assert len(rows) == 1
    assert rows['NUV-2026-SYNC']['status'] == 'Cancelled'
    assert rows['NUV-2026-SYNC']['customer'] == 'Aria'
    assert captured_payloads[-1]['action'] == 'update_status'
    assert captured_payloads[-1]['order_id'] == 'NUV-2026-SYNC'
    assert captured_payloads[-1]['order_status'] == 'Cancelled'

    # 2. Delivered status updates existing row (no duplicate row created)
    assert sheets_service.update_order_status_in_google_sheets('NUV-2026-SYNC', 'Delivered', settings=cfg) is True
    assert len(rows) == 1
    assert rows['NUV-2026-SYNC']['status'] == 'Delivered'

    # 3. Missing Order ID or invalid status returns False without raising
    assert sheets_service.update_order_status_in_google_sheets('NUV-DOES-NOT-EXIST', 'Delivered', settings=cfg) is False
    assert sheets_service.update_order_status_in_google_sheets('NUV-2026-SYNC', 'InvalidStatus', settings=cfg) is False

    # 4. Network error returns False safely without raising
    class BrokenClient:
        def __init__(self, timeout=15.0, follow_redirects=True):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, json=None, headers=None):
            raise httpx.ConnectError('Sheets unreachable')

    monkeypatch.setattr(sheets_service.httpx, 'Client', BrokenClient)
    assert sheets_service.update_order_status_in_google_sheets('NUV-2026-SYNC', 'Shipped', settings=cfg) is False

    # 5. Admin router triggers sync once on genuine change and preserves DB update if Sheets raises
    sheet_calls: list[tuple[str, str]] = []
    monkeypatch.setattr(account_router, 'send_order_confirmation_email', lambda o: True)
    monkeypatch.setattr(account_router, 'send_admin_order_notification_email', lambda o: True)
    monkeypatch.setattr(account_router, 'record_order_in_google_sheets', lambda o: True)
    monkeypatch.setattr(admin_ops, 'send_order_shipped_email', lambda o: True)
    monkeypatch.setattr(admin_ops, 'send_order_delivered_email', lambda o: True)
    monkeypatch.setattr(
        admin_ops,
        'update_order_status_in_google_sheets',
        lambda oid, st: sheet_calls.append((oid, st)) or True,
    )

    suffix = uuid.uuid4().hex[:8]
    admin_email = f'sh_adm_{suffix}@example.com'
    cust_email = f'sh_cust_{suffix}@example.com'
    prod_id = None
    order_id = None

    with SessionLocal() as db:
        admin = User(name='Adm', email=admin_email, password_hash=hash_password('AdminPass123!'), role='admin', is_active=True)
        cust = User(name='Cust', email=cust_email, password_hash=hash_password('CustPass123!'), role='customer', is_active=True)
        db.add_all([admin, cust])
        db.commit()
        db.refresh(admin)
        db.refresh(cust)
        admin_hdr = {'Authorization': f'Bearer {create_access_token(str(admin.id), "admin")}'}
        cust_hdr = {'Authorization': f'Bearer {create_access_token(str(cust.id), "customer")}'}

    try:
        prod = client.post(
            '/api/v1/admin/products',
            headers=admin_hdr,
            json={
                'name': f'Sync Shoe {suffix}',
                'sku': f'SYN-{suffix.upper()}',
                'segment': 'Men',
                'category': 'Formal Shoes',
                'description': 'Tests Google Sheets status synchronization.',
                'price': 190,
                'is_available': True,
            },
        ).json()
        prod_id = prod['id']

        color_id = client.post(
            f'/api/v1/admin/products/{prod_id}/colors',
            headers=admin_hdr,
            json={'name': 'Espresso', 'hex': '#4D1315', 'sizes': ['9'], 'default_stock': 3},
        ).json()['colors'][0]['id']

        png = (
            b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01'
            b'\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc```\x00\x00'
            b'\x00\x04\x00\x01\xf6\x178U\x00\x00\x00\x00IEND\xaeB`\x82'
        )
        img_id = client.post(
            f'/api/v1/admin/colors/{color_id}/images',
            headers=admin_hdr,
            files=[('files', ('side.png', png, 'image/png'))],
        ).json()['colors'][0]['image_items'][0]['id']

        ord_res = client.post(
            '/api/v1/orders',
            headers=cust_hdr,
            json={
                'items': [{'product_id': prod_id, 'size': '9', 'color_name': 'Espresso', 'quantity': 1}],
                'shipping_address': {
                    'full_name': 'Cust',
                    'phone': '+1 555 0101',
                    'street': '10 Mercer St',
                    'city': 'New York',
                    'state': 'NY',
                    'postal_code': '10012',
                    'country': 'United States',
                },
                'payment_method': 'Cash on Delivery',
            },
        )
        assert ord_res.status_code == 201
        order_id = ord_res.json()['id']
        order_num = ord_res.json()['order_number']

        # Processing -> Cancelled syncs once; repeating Cancelled does NOT re-sync
        assert client.patch(f'/api/v1/admin/orders/{order_id}/status', headers=admin_hdr, json={'status': 'Processing'}).status_code == 200
        assert client.patch(f'/api/v1/admin/orders/{order_id}/status', headers=admin_hdr, json={'status': 'Cancelled'}).status_code == 200
        assert client.patch(f'/api/v1/admin/orders/{order_id}/status', headers=admin_hdr, json={'status': 'Cancelled'}).status_code == 200
        assert sheet_calls == [(order_num, 'Processing'), (order_num, 'Cancelled')]

        # Sheets outage must NOT undo DB status update
        def sheets_boom(oid, st):
            raise RuntimeError('Sheets outage')

        monkeypatch.setattr(admin_ops, 'update_order_status_in_google_sheets', sheets_boom)
        r_deliv = client.patch(f'/api/v1/admin/orders/{order_id}/status', headers=admin_hdr, json={'status': 'Delivered'})
        assert r_deliv.status_code == 200
        assert r_deliv.json()['status'] == 'Delivered'

        client.delete(f'/api/v1/admin/images/{img_id}', headers=admin_hdr)
    finally:
        with SessionLocal() as db:
            if order_id:
                db.execute(delete(OrderItem).where(OrderItem.order_id == uuid.UUID(order_id)))
                db.execute(delete(Order).where(Order.id == uuid.UUID(order_id)))
            if prod_id:
                db.execute(delete(Product).where(Product.id == uuid.UUID(prod_id)))
            db.execute(delete(User).where(User.email.in_([admin_email, cust_email])))
            db.commit()
