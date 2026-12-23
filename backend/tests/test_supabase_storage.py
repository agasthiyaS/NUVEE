import uuid
import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.core.config import Settings
from app.core.database import SessionLocal
from app.core.security import create_access_token, hash_password
from app.main import app
from app.models.catalog import Product
from app.models.user import User
from app.services import storage_service

client = TestClient(app)

VALID_PNG_BYTES = (
    b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01'
    b'\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc```\x00\x00'
    b'\x00\x04\x00\x01\xf6\x178U\x00\x00\x00\x00IEND\xaeB`\x82'
)


def _supabase_settings() -> Settings:
    return Settings(
        storage_backend='supabase',
        supabase_url='https://demo-project.supabase.co',
        supabase_service_role_key='test-service-role-key',
        supabase_storage_bucket='nuvee-product-images',
    )


def test_storage_service_supabase_upload_and_delete(monkeypatch):
    calls: list[tuple[str, str, bytes | None, str | None]] = []

    class FakeClient:
        def __init__(self, timeout=30.0):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, headers=None, content=None):
            calls.append(('POST', url, content, headers.get('Content-Type') if headers else None))
            return httpx.Response(200, json={'Key': 'nuvee-product-images/products/1/2/a.png'})

        def delete(self, url, headers=None):
            calls.append(('DELETE', url, None, None))
            return httpx.Response(200, json={'message': 'deleted'})

    monkeypatch.setattr(storage_service.httpx, 'Client', FakeClient)

    cfg = _supabase_settings()
    obj_path = 'products/11111111-1111-1111-1111-111111111111/22222222-2222-2222-2222-222222222222/test.png'
    public_url = storage_service.upload_image(VALID_PNG_BYTES, obj_path, 'image/png', settings=cfg)

    assert public_url == (
        f'https://demo-project.supabase.co/storage/v1/object/public/nuvee-product-images/{obj_path}'
    )
    assert len(calls) == 1
    assert calls[0][0] == 'POST'
    assert calls[0][1] == f'https://demo-project.supabase.co/storage/v1/object/nuvee-product-images/{obj_path}'
    # Exact raw bytes preserved without compression/resizing
    assert calls[0][2] == VALID_PNG_BYTES
    assert calls[0][3] == 'image/png'

    storage_service.delete_image(public_url, settings=cfg)
    assert len(calls) == 2
    assert calls[1][0] == 'DELETE'
    assert calls[1][1] == f'https://demo-project.supabase.co/storage/v1/object/nuvee-product-images/{obj_path}'

    # Static storefront assets (/images/...) must never trigger a remote delete
    storage_service.delete_image('/images/products/men/sienna-suede-loafer/sand/side.png', settings=cfg)
    assert len(calls) == 2


def test_storage_api_upload_retrieve_reorder_delete_with_supabase(monkeypatch):
    cfg = _supabase_settings()
    monkeypatch.setattr(storage_service, 'get_settings', lambda: cfg)

    uploaded_objects: dict[str, bytes] = {}
    deleted_objects: list[str] = []

    class FakeClient:
        def __init__(self, timeout=30.0):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, headers=None, content=None):
            uploaded_objects[url] = content
            return httpx.Response(200, json={'Key': url})

        def delete(self, url, headers=None):
            deleted_objects.append(url)
            uploaded_objects.pop(url, None)
            return httpx.Response(200, json={'message': 'deleted'})

    monkeypatch.setattr(storage_service.httpx, 'Client', FakeClient)

    suffix = uuid.uuid4().hex[:8]
    admin_email = f'supa_admin_{suffix}@example.com'
    prod_id = None

    with SessionLocal() as db:
        admin = User(
            name='Storage Admin',
            email=admin_email,
            password_hash=hash_password('AdminPass123!'),
            role='admin',
            is_active=True,
        )
        db.add(admin)
        db.commit()
        db.refresh(admin)
        admin_hdr = {'Authorization': f'Bearer {create_access_token(str(admin.id), "admin")}'}

    try:
        prod = client.post(
            '/api/v1/admin/products',
            headers=admin_hdr,
            json={
                'name': f'Supabase Test Loafer {suffix}',
                'sku': f'SUPA-{suffix.upper()}',
                'segment': 'Men',
                'category': 'Formal Shoes',
                'description': 'Verifies Supabase Storage persistence end-to-end.',
                'price': 280,
                'is_available': True,
            },
        )
        assert prod.status_code == 201, prod.text
        prod_id = prod.json()['id']

        color_res = client.post(
            f'/api/v1/admin/products/{prod_id}/colors',
            headers=admin_hdr,
            json={'name': 'Burgundy', 'hex': '#4D1315', 'sizes': ['9'], 'default_stock': 4},
        )
        assert color_res.status_code == 201
        color_id = color_res.json()['colors'][0]['id']

        # Invalid MIME type rejected before hitting Supabase
        bad = client.post(
            f'/api/v1/admin/colors/{color_id}/images',
            headers=admin_hdr,
            files=[('files', ('bad.gif', b'GIF89a', 'image/gif'))],
        )
        assert bad.status_code == 400
        assert len(uploaded_objects) == 0

        # Valid PNG upload persists raw bytes in Supabase Storage & stores public URL in Postgres
        up = client.post(
            f'/api/v1/admin/colors/{color_id}/images',
            headers=admin_hdr,
            files=[
                ('files', ('side.png', VALID_PNG_BYTES, 'image/png')),
                ('files', ('top.png', VALID_PNG_BYTES, 'image/png')),
            ],
            data={'view_type': 'side'},
        )
        assert up.status_code == 201, up.text
        items = up.json()['colors'][0]['image_items']
        assert len(items) == 2
        assert all(
            item['url'].startswith(
                'https://demo-project.supabase.co/storage/v1/object/public/nuvee-product-images/products/'
            )
            for item in items
        )
        assert len(uploaded_objects) == 2
        assert all(raw == VALID_PNG_BYTES for raw in uploaded_objects.values())

        # Retrieval via public storefront API returns the Supabase public URLs
        public = client.get(f'/api/v1/products/{prod_id}')
        assert public.status_code == 200
        assert public.json()['colors'][0]['images'] == [items[0]['url'], items[1]['url']]

        # Reorder preserves URLs
        reord = client.patch(
            f'/api/v1/admin/colors/{color_id}/images/reorder',
            headers=admin_hdr,
            json={'image_ids': [items[1]['id'], items[0]['id']]},
        )
        assert reord.status_code == 200
        assert reord.json()['colors'][0]['image_items'][0]['id'] == items[1]['id']

        # Deleting one image removes storage object AND DB row
        del_one = client.delete(f'/api/v1/admin/images/{items[0]["id"]}', headers=admin_hdr)
        assert del_one.status_code == 200
        assert len(del_one.json()['colors'][0]['image_items']) == 1
        assert len(deleted_objects) == 1

        # Deleting the colour cascades and deletes remaining storage object
        del_color = client.delete(f'/api/v1/admin/colors/{color_id}', headers=admin_hdr)
        assert del_color.status_code == 200
        assert del_color.json()['colors'] == []
        assert len(deleted_objects) == 2
        assert len(uploaded_objects) == 0
    finally:
        with SessionLocal() as db:
            if prod_id:
                db.execute(delete(Product).where(Product.id == uuid.UUID(prod_id)))
            db.execute(delete(User).where(User.email == admin_email))
            db.commit()


def test_storage_upload_failure_returns_502_and_rolls_back(monkeypatch):
    cfg = _supabase_settings()
    monkeypatch.setattr(storage_service, 'get_settings', lambda: cfg)

    calls = {'post': 0, 'delete': 0}

    class FailingSecondUploadClient:
        def __init__(self, timeout=30.0):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, headers=None, content=None):
            calls['post'] += 1
            if calls['post'] == 1:
                return httpx.Response(200, json={'Key': url})
            return httpx.Response(500, json={'error': 'storage error'})

        def delete(self, url, headers=None):
            calls['delete'] += 1
            return httpx.Response(200, json={'message': 'deleted'})

    monkeypatch.setattr(storage_service.httpx, 'Client', FailingSecondUploadClient)

    suffix = uuid.uuid4().hex[:8]
    admin_email = f'supa_fail_{suffix}@example.com'
    prod_id = None

    with SessionLocal() as db:
        admin = User(
            name='Storage Fail Admin',
            email=admin_email,
            password_hash=hash_password('AdminPass123!'),
            role='admin',
            is_active=True,
        )
        db.add(admin)
        db.commit()
        db.refresh(admin)
        admin_hdr = {'Authorization': f'Bearer {create_access_token(str(admin.id), "admin")}'}

    try:
        prod = client.post(
            '/api/v1/admin/products',
            headers=admin_hdr,
            json={
                'name': f'Fail Rollback Shoe {suffix}',
                'sku': f'FAIL-{suffix.upper()}',
                'segment': 'Women',
                'category': 'Heels',
                'description': 'Verifies batch rollback when Supabase Storage errors.',
                'price': 220,
                'is_available': True,
            },
        ).json()
        prod_id = prod['id']

        color_id = client.post(
            f'/api/v1/admin/products/{prod_id}/colors',
            headers=admin_hdr,
            json={'name': 'Cream', 'hex': '#F5E8D0', 'sizes': ['7'], 'default_stock': 2},
        ).json()['colors'][0]['id']

        res = client.post(
            f'/api/v1/admin/colors/{color_id}/images',
            headers=admin_hdr,
            files=[
                ('files', ('one.png', VALID_PNG_BYTES, 'image/png')),
                ('files', ('two.png', VALID_PNG_BYTES, 'image/png')),
            ],
        )
        assert res.status_code == 502
        assert calls['post'] == 2
        assert calls['delete'] == 1  # rolled back the first uploaded object

        # Ensure zero DB image rows were committed
        after = client.get(f'/api/v1/products/{prod_id}').json()
        assert after['colors'][0]['images'] == []
    finally:
        with SessionLocal() as db:
            if prod_id:
                db.execute(delete(Product).where(Product.id == uuid.UUID(prod_id)))
            db.execute(delete(User).where(User.email == admin_email))
            db.commit()
