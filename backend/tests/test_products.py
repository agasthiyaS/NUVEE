import uuid
from datetime import date
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.main import app
from app.core.database import SessionLocal
from app.core.security import create_access_token, hash_password
from app.models.catalog import Category, Product
from app.models.order import Order, OrderItem
from app.models.user import User

client = TestClient(app)


@pytest.fixture()
def auth_headers():
    suffix = uuid.uuid4().hex[:8]
    admin_email = f'p4_admin_{suffix}@example.com'
    cust_email = f'p4_cust_{suffix}@example.com'

    with SessionLocal() as db:
        admin = User(
            name='Phase4 Admin',
            email=admin_email,
            password_hash=hash_password('AdminPass123!'),
            role='admin',
            is_active=True,
        )
        cust = User(
            name='Phase4 Customer',
            email=cust_email,
            password_hash=hash_password('CustPass123!'),
            role='customer',
            is_active=True,
        )
        db.add_all([admin, cust])
        db.commit()
        db.refresh(admin)
        db.refresh(cust)

        admin_tok = create_access_token(str(admin.id), 'admin')
        cust_tok = create_access_token(str(cust.id), 'customer')
        cust_id = cust.id

    yield (
        {'Authorization': f'Bearer {admin_tok}'},
        {'Authorization': f'Bearer {cust_tok}'},
        cust_id,
    )

    with SessionLocal() as db:
        db.execute(delete(User).where(User.email.in_([admin_email, cust_email])))
        db.commit()


def test_product_management_and_rbac(auth_headers):
    admin_hdr, cust_hdr, cust_id = auth_headers
    suffix = uuid.uuid4().hex[:6].upper()
    sku = f'NUV-TEST-{suffix}'
    created_id = None

    try:
        # 1. Customer cannot access admin stats or create product (403)
        assert client.get('/api/v1/admin/stats', headers=cust_hdr).status_code == 403
        assert (
            client.post(
                '/api/v1/admin/products',
                headers=cust_hdr,
                json={
                    'name': 'Unauthorized Shoe',
                    'sku': f'UNAUTH-{suffix}',
                    'segment': 'Men',
                    'category': 'Sneakers',
                    'description': 'Should be blocked.',
                    'price': 200,
                },
            ).status_code
            == 403
        )

        # 2. Price validation on backend (discount_price >= price rejected)
        bad_price = client.post(
            '/api/v1/admin/products',
            headers=admin_hdr,
            json={
                'name': 'Invalid Price Shoe',
                'sku': f'BAD-{suffix}',
                'segment': 'Men',
                'category': 'Sneakers',
                'description': 'Invalid pricing test.',
                'price': 200,
                'discount_price': 250,
            },
        )
        assert bad_price.status_code == 422

        # 3. Admin creates a Draft product
        create_res = client.post(
            '/api/v1/admin/products',
            headers=admin_hdr,
            json={
                'name': f'Phase4 Loafer {suffix}',
                'subtitle': 'Test Suede Edition',
                'sku': sku,
                'segment': 'Men',
                'category': 'Casual Shoes',
                'description': 'Crafted suede loafer created during Phase 4 tests.',
                'price': 300,
                'discount_price': 240,
                'is_available': False,
                'is_new_arrival': True,
                'is_trending': True,
            },
        )
        assert create_res.status_code == 201, create_res.text
        created = create_res.json()
        created_id = created['id']
        assert created['sku'] == sku
        assert created['discount_percent'] == 20
        assert created['is_available'] is False

        # 4. Customer CANNOT see Draft product
        pub_list = client.get('/api/v1/products').json()
        assert all(p['id'] != created_id for p in pub_list)
        assert client.get(f'/api/v1/products/{created_id}').status_code == 404

        # 5. Admin edits and publishes the product
        edit_res = client.put(
            f'/api/v1/admin/products/{created_id}',
            headers=admin_hdr,
            json={
                'name': f'Phase4 Loafer Updated {suffix}',
                'price': 320,
                'discount_price': 0,
                'is_available': True,
            },
        )
        assert edit_res.status_code == 200
        edited = edit_res.json()
        assert edited['name'] == f'Phase4 Loafer Updated {suffix}'
        assert edited['price'] == 320
        assert edited['is_available'] is True

        # 6. Customer CAN now see published product
        pub_detail = client.get(f'/api/v1/products/{created_id}')
        assert pub_detail.status_code == 200
        assert pub_detail.json()['name'] == f'Phase4 Loafer Updated {suffix}'

        # 7. Admin dashboard stats reflect DB records
        stats_res = client.get('/api/v1/admin/stats', headers=admin_hdr)
        assert stats_res.status_code == 200
        stats = stats_res.json()
        assert stats['total_products'] >= 1
        assert stats['published_products'] >= 1
        assert stats['total_products'] == stats['published_products'] + stats['draft_products']

        # 8. Admin deletes product with no orders -> hard delete
        del_res = client.delete(f'/api/v1/admin/products/{created_id}', headers=admin_hdr)
        assert del_res.status_code == 200
        assert del_res.json()['deleted'] is True
        created_id = None

        # 9. Safe deletion when product has an existing order -> archived (unpublished)
        order_prod = client.post(
            '/api/v1/admin/products',
            headers=admin_hdr,
            json={
                'name': f'Ordered Shoe {suffix}',
                'sku': f'ORD-{suffix}',
                'segment': 'Women',
                'category': 'Heels',
                'description': 'Product linked to an order.',
                'price': 350,
                'is_available': True,
            },
        ).json()
        ord_prod_id = uuid.UUID(order_prod['id'])

        with SessionLocal() as db:
            ord_row = Order(
                order_number=f'NUV-TEST-{suffix}',
                user_id=cust_id,
                subtotal_cents=35000,
                discount_cents=0,
                shipping_cents=0,
                total_cents=35000,
                status='Confirmed',
                payment_status='Paid',
                payment_method='Test',
                shipping_address_json={'city': 'NY'},
            )
            db.add(ord_row)
            db.flush()
            db.add(
                OrderItem(
                    order_id=ord_row.id,
                    product_id=ord_prod_id,
                    product_name=order_prod['name'],
                    size='7',
                    color_name='Cream',
                    quantity=1,
                    unit_price_cents=35000,
                )
            )
            db.commit()
            ord_row_id = ord_row.id

        safe_del = client.delete(f'/api/v1/admin/products/{ord_prod_id}', headers=admin_hdr)
        assert safe_del.status_code == 200
        assert safe_del.json()['deleted'] is False
        assert safe_del.json()['archived'] is True
        assert client.get(f'/api/v1/products/{ord_prod_id}').status_code == 404

        with SessionLocal() as db:
            db.execute(delete(OrderItem).where(OrderItem.order_id == ord_row_id))
            db.execute(delete(Order).where(Order.id == ord_row_id))
            db.execute(delete(Product).where(Product.id == ord_prod_id))
            db.commit()
    finally:
        if created_id:
            with SessionLocal() as db:
                db.execute(delete(Product).where(Product.id == uuid.UUID(created_id)))
                db.commit()
