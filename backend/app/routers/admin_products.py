from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_admin
from app.models.catalog import Category, Product, ProductVariant
from app.models.order import Order, OrderItem
from app.models.user import User
from app.schemas.catalog import (
    AdminProductCreate,
    AdminProductListResponse,
    AdminProductUpdate,
    AdminStatsOut,
    DeleteProductResponse,
    ProductOut,
)
from app.services.catalog_serializer import product_load_options, serialize_product

router = APIRouter(prefix='/api/v1/admin', tags=['Admin Products'])


def _resolve_category(db: Session, name: str, segment: str) -> Category:
    cat = db.scalar(
        select(Category).where(
            func.lower(Category.name) == name.strip().lower(),
            Category.segment == segment,
        )
    )
    if not cat:
        cat = Category(
            name=name.strip(),
            segment=segment,
            description=f"{segment}'s {name.strip()} collection.",
            image_url='/images/categories/men-formal.jpg',
            is_active=True,
        )
        db.add(cat)
        db.flush()
    return cat


def _compute_discount_percent(
    price_dollars: float,
    discount_price: float | None,
    discount_percent: int | None,
) -> int:
    if discount_price is not None:
        if discount_price <= 0:
            return 0
        if discount_price >= price_dollars:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail='Discount price must be less than regular price.',
            )
        pct = round(((price_dollars - discount_price) / price_dollars) * 100)
        return max(0, min(90, pct))
    return discount_percent or 0


@router.get('/stats', response_model=AdminStatsOut)
def get_admin_stats(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    products = db.scalars(select(Product).options(selectinload_variants := None) if False else select(Product)).all()
    total_products = len(products)
    published_products = sum(1 for p in products if p.is_available)
    draft_products = total_products - published_products
    new_arrivals = sum(1 for p in products if p.is_new_arrival)

    # Stock per product
    stock_rows = db.execute(
        select(ProductVariant.product_id, func.coalesce(func.sum(ProductVariant.stock), 0))
        .group_by(ProductVariant.product_id)
    ).all()
    stock_map = {pid: int(total) for pid, total in stock_rows}
    out_of_stock_products = sum(1 for p in products if stock_map.get(p.id, 0) <= 0)

    total_customers = int(
        db.scalar(select(func.count(User.id)).where(User.role == 'customer')) or 0
    )

    orders = db.scalars(select(Order)).all()
    total_orders = len(orders)
    pending_orders = sum(1 for o in orders if o.status == 'Pending')
    completed_orders = sum(1 for o in orders if o.status == 'Delivered')
    total_revenue = round(
        sum(o.total_cents for o in orders if o.status != 'Cancelled') / 100, 2
    )

    return AdminStatsOut(
        total_products=total_products,
        published_products=published_products,
        draft_products=draft_products,
        out_of_stock_products=out_of_stock_products,
        new_arrivals=new_arrivals,
        total_customers=total_customers,
        total_orders=total_orders,
        pending_orders=pending_orders,
        completed_orders=completed_orders,
        total_revenue=total_revenue,
    )


@router.get('/products', response_model=AdminProductListResponse)
def list_admin_products(
    search: str | None = Query(default=None),
    segment: str | None = Query(default=None),
    status_filter: str | None = Query(default='all'),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Product)
        .options(*product_load_options())
        .order_by(Product.created_at.desc())
    )
    if segment and segment != 'All':
        stmt = stmt.where(Product.segment == segment)
    if status_filter == 'published':
        stmt = stmt.where(Product.is_available.is_(True))
    elif status_filter == 'draft':
        stmt = stmt.where(Product.is_available.is_(False))

    products = db.scalars(stmt).all()
    q = search.strip().lower() if search else ''
    serialized: list[ProductOut] = []
    for p in products:
        out = serialize_product(p)
        if q:
            haystack = f'{out.name} {out.sku} {out.category} {out.segment}'.lower()
            if q not in haystack:
                continue
        serialized.append(out)

    total = len(serialized)
    start = (page - 1) * page_size
    end = start + page_size

    return AdminProductListResponse(
        items=serialized[start:end],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get('/products/{product_id}', response_model=ProductOut)
def get_admin_product(
    product_id: UUID,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    product = db.scalar(
        select(Product).options(*product_load_options()).where(Product.id == product_id)
    )
    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail='Product not found.',
        )
    return serialize_product(product)


@router.post('/products', response_model=ProductOut, status_code=status.HTTP_201_CREATED)
def create_admin_product(
    payload: AdminProductCreate,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    sku_clean = payload.sku.strip().upper()
    existing = db.scalar(select(Product).where(func.upper(Product.sku) == sku_clean))
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f'SKU {sku_clean} already exists.',
        )

    cat = _resolve_category(db, payload.category, payload.segment)
    discount_pct = _compute_discount_percent(
        payload.price, payload.discount_price, payload.discount_percent
    )

    product = Product(
        sku=sku_clean,
        name=payload.name.strip(),
        subtitle=payload.subtitle.strip(),
        segment=payload.segment,
        category_id=cat.id,
        collection=payload.collection.strip() or 'Atelier Essentials',
        description=payload.description.strip(),
        materials=payload.materials.strip(),
        price_cents=round(payload.price * 100),
        discount_percent=discount_pct,
        is_available=payload.is_available,
        is_new_arrival=payload.is_new_arrival,
        is_trending=payload.is_trending,
        is_best_seller=False,
    )
    db.add(product)
    db.commit()

    created = db.scalar(
        select(Product).options(*product_load_options()).where(Product.id == product.id)
    )
    return serialize_product(created)


def _apply_product_update(
    product: Product,
    payload: AdminProductUpdate,
    db: Session,
) -> Product:
    if payload.sku is not None:
        sku_clean = payload.sku.strip().upper()
        dup = db.scalar(
            select(Product).where(
                func.upper(Product.sku) == sku_clean, Product.id != product.id
            )
        )
        if dup:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f'SKU {sku_clean} already exists.',
            )
        product.sku = sku_clean

    if payload.name is not None:
        product.name = payload.name.strip()
    if payload.subtitle is not None:
        product.subtitle = payload.subtitle.strip()
    if payload.collection is not None:
        product.collection = payload.collection.strip()
    if payload.description is not None:
        product.description = payload.description.strip()
    if payload.materials is not None:
        product.materials = payload.materials.strip()

    target_segment = payload.segment or product.segment
    if payload.segment is not None:
        product.segment = payload.segment

    if payload.category is not None:
        cat = _resolve_category(db, payload.category, target_segment)
        product.category_id = cat.id
    elif payload.segment is not None and product.category:
        cat = _resolve_category(db, product.category.name, target_segment)
        product.category_id = cat.id

    if payload.price is not None:
        product.price_cents = round(payload.price * 100)

    current_price_dollars = product.price_cents / 100
    if payload.discount_price is not None or payload.discount_percent is not None:
        product.discount_percent = _compute_discount_percent(
            current_price_dollars, payload.discount_price, payload.discount_percent
        )

    if payload.is_available is not None:
        product.is_available = payload.is_available
    if payload.is_new_arrival is not None:
        product.is_new_arrival = payload.is_new_arrival
    if payload.is_trending is not None:
        product.is_trending = payload.is_trending

    db.commit()
    refreshed = db.scalar(
        select(Product).options(*product_load_options()).where(Product.id == product.id)
    )
    return refreshed


@router.put('/products/{product_id}', response_model=ProductOut)
@router.patch('/products/{product_id}', response_model=ProductOut)
def update_admin_product(
    product_id: UUID,
    payload: AdminProductUpdate,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    product = db.scalar(
        select(Product).options(*product_load_options()).where(Product.id == product_id)
    )
    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail='Product not found.',
        )
    updated = _apply_product_update(product, payload, db)
    return serialize_product(updated)


@router.delete('/products/{product_id}', response_model=DeleteProductResponse)
def delete_admin_product(
    product_id: UUID,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    product = db.scalar(select(Product).where(Product.id == product_id))
    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail='Product not found.',
        )

    has_orders = db.scalar(
        select(OrderItem.id).where(OrderItem.product_id == product_id).limit(1)
    )
    if has_orders:
        product.is_available = False
        db.commit()
        return DeleteProductResponse(
            deleted=False,
            archived=True,
            detail='Product is linked to existing orders and was safely unpublished (archived) instead of deleted.',
        )

    db.delete(product)
    db.commit()
    return DeleteProductResponse(
        deleted=True,
        archived=False,
        detail='Product permanently deleted.',
    )
