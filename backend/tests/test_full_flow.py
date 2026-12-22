import uuid
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.main import app
from app.core.database import SessionLocal
from app.core.security import create_access_token, hash_password
from app.models.catalog import Product
from app.models.order import Order, OrderItem, WishlistItem
from app.models.user import Address, User

client = TestClient(app)

# Minimal valid 1x1 PNG bytes
VALID_PNG_BYTES = (
    b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01'
    b'\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc```\x00\x00'
    b'\x00\x04\x00\x01\xf6\x178U\x00\x00\x00\x00IEND\xaeB`\x82'
)


@pytest.fixture()
def actors():
    suffix = uuid.uuid4().hex[:8]
    admin_email = f'ff_admin_{suffix}@example.com'
    cust1_email = f'ff_cust1_{suffix}@example.com'
    cust2_email = f'ff_cust2_{suffix}@example.com'

    with SessionLocal() as db:
        admin = User(
            name='FullFlow Admin',
            email=admin_email,
            password_hash=hash_password('AdminPass123!'),
            role='admin',
            is_active=True,
        )
        cust1 = User(
            name='FullFlow Customer 1',
            email=cust1_email,
            password_hash=hash_password('CustPass123!'),
            role='customer',
            is_active=True,
        )
        cust2 = User(
            name='FullFlow Customer 2',
            email=cust2_email,
            password_hash=hash_password('CustPass123!'),
            role='customer',
            is_active=True,
        )
        db.add_all([admin, cust1, cust2])
        db.commit()
        db.refresh(admin)
        db.refresh(cust1)
        db.refresh(cust2)

        yield {
            'admin_hdr': {'Authorization': f'Bearer {create_access_token(str(admin.id), "admin")}'},
            'cust1_hdr': {'Authorization': f'Bearer {create_access_token(str(cust1.id), "customer")}'},
            'cust2_hdr': {'Authorization': f'Bearer {create_access_token(str(cust2.id), "customer")}'},
            'cust1_id': cust1.id,
            'cust2_id': cust2.id,
            'emails': [admin_email, cust1_email, cust2_email],
        }

    with SessionLocal() as db:
        for uid in (cust1.id, cust2.id):
            ord_ids = db.scalars(select_orders := __import__('sqlalchemy').select(Order.id).where(Order.user_id == uid)).all()
            if ord_ids:
                db.execute(delete(OrderItem).where(OrderItem.order_id.in_(ord_ids)))
                db.execute(delete(Order).where(Order.id.in_(ord_ids)))
            db.execute(delete(WishlistItem).where(WishlistItem.user_id == uid))
            db.execute(delete(Address).where(Address.user_id == uid))
        db.execute(delete(User).where(User.email.in_([admin_email, cust1_email, cust2_email])))
        db.commit()


def test_variants_images_cart_checkout_orders_customers(actors):
    admin_hdr = actors['admin_hdr']
    cust1_hdr = actors['cust1_hdr']
    cust2_hdr = actors['cust2_hdr']
    suffix = uuid.uuid4().hex[:6].upper()
    prod_id = None

    try:
        # 1. Admin creates product
        prod = client.post(
            '/api/v1/admin/products',
            headers=admin_hdr,
            json={
                'name': f'Atelier Derby {suffix}',
                'sku': f'FF-{suffix}',
                'segment': 'Men',
                'category': 'Formal Shoes',
                'description': 'Hand-finished leather derby for end-to-end tests.',
                'price': 300,
                'is_available': True,
            },
        ).json()
        prod_id = prod['id']

        # 2. Admin adds colour variant + sizes
        with_color = client.post(
            f'/api/v1/admin/products/{prod_id}/colors',
            headers=admin_hdr,
            json={
                'name': 'Espresso',
                'hex': '#4D1315',
                'sizes': ['8', '9'],
                'default_stock': 3,
            },
        )
        assert with_color.status_code == 201
        color_id = with_color.json()['colors'][0]['id']
        variant_8_id = next(v['id'] for v in with_color.json()['variants'] if v['size'] == '8')

        # 3. Invalid image upload rejected (400), valid PNG accepted (201)
        bad_upload = client.post(
            f'/api/v1/admin/colors/{color_id}/images',
            headers=admin_hdr,
            files=[('files', ('evil.txt', b'not an image', 'text/plain'))],
        )
        assert bad_upload.status_code == 400

        good_upload = client.post(
            f'/api/v1/admin/colors/{color_id}/images',
            headers=admin_hdr,
            files=[
                ('files', ('side.png', VALID_PNG_BYTES, 'image/png')),
                ('files', ('top.png', VALID_PNG_BYTES, 'image/png')),
            ],
        )
        assert good_upload.status_code == 201
        img_items = good_upload.json()['colors'][0]['image_items']
        assert len(img_items) == 2

        # Reorder images (make second image main)
        reorder = client.patch(
            f'/api/v1/admin/colors/{color_id}/images/reorder',
            headers=admin_hdr,
            json={'image_ids': [img_items[1]['id'], img_items[0]['id']]},
        )
        assert reorder.status_code == 200
        assert reorder.json()['colors'][0]['image_items'][0]['id'] == img_items[1]['id']

        # Update variant stock
        stock_upd = client.patch(
            f'/api/v1/admin/variants/{variant_8_id}',
            headers=admin_hdr,
            json={'stock': 2},
        )
        assert stock_upd.status_code == 200

        # 4. Customer wishlist persistence
        wl_add = client.post(f'/api/v1/account/wishlist/{prod_id}', headers=cust1_hdr)
        assert wl_add.status_code == 200
        assert prod_id in wl_add.json()

        # 5. Customer address & cart validation
        addr_res = client.post(
            '/api/v1/account/addresses',
            headers=cust1_hdr,
            json={
                'label': 'Home',
                'full_name': 'FullFlow Customer 1',
                'phone': '+1 555 0100',
                'street': '100 Mercer St',
                'city': 'New York',
                'state': 'NY',
                'postal_code': '10012',
                'country': 'United States',
                'is_default': True,
            },
        )
        assert addr_res.status_code == 201

        cart_val = client.post(
            '/api/v1/cart/validate',
            json={'items': [{'product_id': prod_id, 'size': '8', 'color_name': 'Espresso', 'quantity': 2}]},
        )
        assert cart_val.status_code == 200
        assert cart_val.json()[0]['unit_price'] == 300.0
        assert cart_val.json()[0]['available_stock'] == 2

        # 6. Overselling prevented (409)
        oversell = client.post(
            '/api/v1/orders',
            headers=cust1_hdr,
            json={
                'items': [{'product_id': prod_id, 'size': '8', 'color_name': 'Espresso', 'quantity': 5}],
                'shipping_address': {
                    'full_name': 'FullFlow Customer 1',
                    'phone': '+1 555 0100',
                    'street': '100 Mercer St',
                    'city': 'New York',
                    'state': 'NY',
                    'postal_code': '10012',
                    'country': 'United States',
                },
                'payment_method': 'Cash on Delivery',
            },
        )
        assert oversell.status_code == 409

        # 7. Valid order placement decrements stock from 2 -> 0
        order_res = client.post(
            '/api/v1/orders',
            headers=cust1_hdr,
            json={
                'items': [{'product_id': prod_id, 'size': '8', 'color_name': 'Espresso', 'quantity': 2}],
                'shipping_address': {
                    'full_name': 'FullFlow Customer 1',
                    'phone': '+1 555 0100',
                    'street': '100 Mercer St',
                    'city': 'New York',
                    'state': 'NY',
                    'postal_code': '10012',
                    'country': 'United States',
                },
                'payment_method': 'Cash on Delivery',
            },
        )
        assert order_res.status_code == 201
        order_id = order_res.json()['id']

        after_stock = client.get(f'/api/v1/products/{prod_id}').json()
        v8 = next(v for v in after_stock['variants'] if v['size'] == '8')
        assert v8['stock'] == 0

        # 8. Customer 2 cannot see Customer 1's order, and cannot access admin customers/orders
        assert client.get('/api/v1/orders/my', headers=cust2_hdr).json() == []
        assert client.get('/api/v1/admin/customers', headers=cust2_hdr).status_code == 403
        assert client.get('/api/v1/admin/orders', headers=cust2_hdr).status_code == 403

        # 9. Admin cancels order -> stock restored from 0 -> 2
        cancel_res = client.patch(
            f'/api/v1/admin/orders/{order_id}/status',
            headers=admin_hdr,
            json={'status': 'Cancelled'},
        )
        assert cancel_res.status_code == 200
        assert cancel_res.json()['status'] == 'Cancelled'

        restored = client.get(f'/api/v1/products/{prod_id}').json()
        v8_restored = next(v for v in restored['variants'] if v['size'] == '8')
        assert v8_restored['stock'] == 2

        # 10. Admin customer management + deactivate/activate
        cust_list = client.get('/api/v1/admin/customers', headers=admin_hdr)
        assert cust_list.status_code == 200
        assert 'password_hash' not in cust_list.text

        deact = client.patch(
            f'/api/v1/admin/customers/{actors["cust1_id"]}/status',
            headers=admin_hdr,
            json={'is_active': False},
        )
        assert deact.status_code == 200
        assert deact.json()['is_active'] is False

        # Clean up uploaded images via API
        for img in img_items:
            client.delete(f'/api/v1/admin/images/{img["id"]}', headers=admin_hdr)
    finally:
        if prod_id:
            with SessionLocal() as db:
                db.execute(delete(OrderItem).where(OrderItem.product_id == uuid.UUID(prod_id)))
                db.execute(delete(WishlistItem).where(WishlistItem.product_id == uuid.UUID(prod_id)))
                db.execute(delete(Product).where(Product.id == uuid.UUID(prod_id)))
                db.commit()
