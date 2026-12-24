import logging
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.core.deps import require_admin
from app.models.catalog import Category, ProductVariant
from app.models.order import Offer, Order
from app.models.user import User
from app.routers.account import serialize_order
from app.schemas.catalog import CategoryCreate, CategoryOut, CategoryUpdate
from app.schemas.order import (
    AdminCustomerDetailOut,
    AdminCustomerOut,
    CustomerStatusUpdateRequest,
    OfferCreateRequest,
    OfferOut,
    OrderOut,
    OrderStatusUpdateRequest,
)
from app.services.email_service import (
    send_order_delivered_email,
    send_order_shipped_email,
)
from app.services.sheets_service import update_order_status_in_google_sheets

logger = logging.getLogger(__name__)
router = APIRouter(prefix='/api/v1/admin', tags=['Admin Operations'])


# ---------------- Orders ----------------

@router.get('/orders', response_model=list[OrderOut])
def list_all_orders(
    status_filter: str | None = Query(default=None),
    search: str | None = Query(default=None),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.user))
        .order_by(Order.created_at.desc())
    )
    if status_filter and status_filter != 'All':
        stmt = stmt.where(Order.status == status_filter)

    orders = db.scalars(stmt).all()
    q = search.strip().lower() if search else ''
    result: list[OrderOut] = []
    for o in orders:
        out = serialize_order(o)
        if q:
            haystack = f'{out.order_number} {out.customer_name} {out.customer_email}'.lower()
            if q not in haystack:
                continue
        result.append(out)
    return result


@router.patch('/orders/{order_id}/status', response_model=OrderOut)
def update_order_status(
    order_id: UUID,
    payload: OrderStatusUpdateRequest,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    order = db.scalar(
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.user))
        .where(Order.id == order_id)
        .with_for_update()
    )
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail='Order not found.')

    prev_status = order.status
    next_status = payload.status

    if prev_status != 'Cancelled' and next_status == 'Cancelled':
        # Restore variant stock when cancelling
        for item in order.items:
            if item.variant_id:
                variant = db.scalar(
                    select(ProductVariant)
                    .where(ProductVariant.id == item.variant_id)
                    .with_for_update()
                )
                if variant:
                    variant.stock += item.quantity
        if order.payment_status == 'Paid':
            order.payment_status = 'Refunded'

    elif prev_status == 'Cancelled' and next_status != 'Cancelled':
        # Re-deduct stock if un-cancelling
        for item in order.items:
            if item.variant_id:
                variant = db.scalar(
                    select(ProductVariant)
                    .where(ProductVariant.id == item.variant_id)
                    .with_for_update()
                )
                if not variant or variant.stock < item.quantity:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail=f'Insufficient stock to reinstate {item.product_name} ({item.size}).',
                    )
                variant.stock -= item.quantity

    if next_status == 'Delivered':
        order.payment_status = 'Paid'

    order.status = next_status
    db.commit()
    db.refresh(order)
    order_out = serialize_order(order)

    # Trigger customer email and Google Sheets status sync only after commit and only on genuine transition
    if prev_status != next_status:
        order_dict = order_out.model_dump()
        try:
            if next_status == 'Shipped':
                send_order_shipped_email(order_dict)
            elif next_status == 'Delivered':
                send_order_delivered_email(order_dict)
        except Exception as exc:
            logger.warning(
                'Order status email failed for %s (%s): %s',
                order_out.order_number,
                next_status,
                type(exc).__name__,
            )

        try:
            update_order_status_in_google_sheets(order_out.order_number, next_status)
        except Exception as exc:
            logger.warning(
                'Google Sheets status sync failed for %s (%s): %s',
                order_out.order_number,
                next_status,
                type(exc).__name__,
            )

    return order_out


# ---------------- Customers ----------------

@router.get('/customers', response_model=list[AdminCustomerOut])
def list_customers(
    search: str | None = Query(default=None),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    customers = db.scalars(
        select(User)
        .options(selectinload(User.orders))
        .where(User.role == 'customer')
        .order_by(User.created_at.desc())
    ).all()

    q = search.strip().lower() if search else ''
    result: list[AdminCustomerOut] = []
    for c in customers:
        if q and q not in c.name.lower() and q not in c.email.lower():
            continue
        valid_orders = [o for o in c.orders if o.status != 'Cancelled']
        total_spend = round(sum(o.total_cents for o in valid_orders) / 100, 2)
        result.append(
            AdminCustomerOut(
                id=c.id,
                name=c.name,
                email=c.email,
                phone=c.phone,
                is_active=c.is_active,
                joined_at=c.created_at,
                order_count=len(c.orders),
                total_spend=total_spend,
            )
        )
    return result


@router.get('/customers/{customer_id}', response_model=AdminCustomerDetailOut)
def get_customer_detail(
    customer_id: UUID,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    customer = db.scalar(
        select(User)
        .options(selectinload(User.orders).selectinload(Order.items))
        .where(User.id == customer_id, User.role == 'customer')
    )
    if not customer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail='Customer not found.')

    valid_orders = [o for o in customer.orders if o.status != 'Cancelled']
    total_spend = round(sum(o.total_cents for o in valid_orders) / 100, 2)
    return AdminCustomerDetailOut(
        id=customer.id,
        name=customer.name,
        email=customer.email,
        phone=customer.phone,
        is_active=customer.is_active,
        joined_at=customer.created_at,
        order_count=len(customer.orders),
        total_spend=total_spend,
        orders=[serialize_order(o) for o in sorted(customer.orders, key=lambda x: x.created_at, reverse=True)],
    )


@router.patch('/customers/{customer_id}/status', response_model=AdminCustomerOut)
def toggle_customer_status(
    customer_id: UUID,
    payload: CustomerStatusUpdateRequest,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    customer = db.scalar(
        select(User)
        .options(selectinload(User.orders))
        .where(User.id == customer_id, User.role == 'customer')
    )
    if not customer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail='Customer not found.')

    customer.is_active = payload.is_active
    db.commit()
    db.refresh(customer)

    valid_orders = [o for o in customer.orders if o.status != 'Cancelled']
    total_spend = round(sum(o.total_cents for o in valid_orders) / 100, 2)
    return AdminCustomerOut(
        id=customer.id,
        name=customer.name,
        email=customer.email,
        phone=customer.phone,
        is_active=customer.is_active,
        joined_at=customer.created_at,
        order_count=len(customer.orders),
        total_spend=total_spend,
    )


# ---------------- Categories ----------------

@router.get('/categories', response_model=list[CategoryOut])
def list_admin_categories(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    cats = db.scalars(select(Category).order_by(Category.segment, Category.name)).all()
    return [
        CategoryOut(
            id=c.id,
            name=c.name,
            segment=c.segment,
            description=c.description,
            image=c.image_url,
            is_active=c.is_active,
        )
        for c in cats
    ]


@router.post('/categories', response_model=CategoryOut, status_code=status.HTTP_201_CREATED)
def create_category(
    payload: CategoryCreate,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    dup = db.scalar(
        select(Category).where(
            func.lower(Category.name) == payload.name.strip().lower(),
            Category.segment == payload.segment,
        )
    )
    if dup:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail='Category already exists.')

    cat = Category(
        name=payload.name.strip(),
        segment=payload.segment,
        description=payload.description.strip(),
        image_url=payload.image.strip(),
        is_active=payload.is_active,
    )
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return CategoryOut(
        id=cat.id,
        name=cat.name,
        segment=cat.segment,
        description=cat.description,
        image=cat.image_url,
        is_active=cat.is_active,
    )


@router.patch('/categories/{category_id}', response_model=CategoryOut)
def update_category(
    category_id: UUID,
    payload: CategoryUpdate,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    cat = db.scalar(select(Category).where(Category.id == category_id))
    if not cat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail='Category not found.')

    if payload.name is not None:
        cat.name = payload.name.strip()
    if payload.segment is not None:
        cat.segment = payload.segment
    if payload.description is not None:
        cat.description = payload.description.strip()
    if payload.image is not None:
        cat.image_url = payload.image.strip()
    if payload.is_active is not None:
        cat.is_active = payload.is_active

    db.commit()
    db.refresh(cat)
    return CategoryOut(
        id=cat.id,
        name=cat.name,
        segment=cat.segment,
        description=cat.description,
        image=cat.image_url,
        is_active=cat.is_active,
    )


@router.delete('/categories/{category_id}')
def delete_category(
    category_id: UUID,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    cat = db.scalar(select(Category).where(Category.id == category_id))
    if not cat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail='Category not found.')
    db.delete(cat)
    db.commit()
    return {'detail': 'Category removed.'}


# ---------------- Offers ----------------

@router.get('/offers', response_model=list[OfferOut])
def list_offers(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = db.scalars(select(Offer).order_by(Offer.code)).all()
    return [
        OfferOut(
            id=o.id,
            code=o.code,
            title=o.title,
            description=o.description,
            discount_percent=o.discount_percent,
            min_order_amount=round(o.min_order_cents / 100, 2),
            is_active=o.is_active,
            expires_at=o.expires_at,
        )
        for o in rows
    ]


@router.post('/offers', response_model=OfferOut, status_code=status.HTTP_201_CREATED)
def create_offer(
    payload: OfferCreateRequest,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    code_clean = payload.code.strip().upper()
    dup = db.scalar(select(Offer).where(func.upper(Offer.code) == code_clean))
    if dup:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail='Promo code already exists.')

    offer = Offer(
        code=code_clean,
        title=payload.title.strip(),
        description=payload.description.strip(),
        discount_percent=payload.discount_percent,
        min_order_cents=round(payload.min_order_amount * 100),
        is_active=True,
        expires_at=payload.expires_at,
    )
    db.add(offer)
    db.commit()
    db.refresh(offer)
    return OfferOut(
        id=offer.id,
        code=offer.code,
        title=offer.title,
        description=offer.description,
        discount_percent=offer.discount_percent,
        min_order_amount=round(offer.min_order_cents / 100, 2),
        is_active=offer.is_active,
        expires_at=offer.expires_at,
    )


@router.patch('/offers/{offer_id}/toggle', response_model=OfferOut)
def toggle_offer(
    offer_id: UUID,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    offer = db.scalar(select(Offer).where(Offer.id == offer_id))
    if not offer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail='Offer not found.')
    offer.is_active = not offer.is_active
    db.commit()
    db.refresh(offer)
    return OfferOut(
        id=offer.id,
        code=offer.code,
        title=offer.title,
        description=offer.description,
        discount_percent=offer.discount_percent,
        min_order_amount=round(offer.min_order_cents / 100, 2),
        is_active=offer.is_active,
        expires_at=offer.expires_at,
    )


@router.delete('/offers/{offer_id}')
def delete_offer(
    offer_id: UUID,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    offer = db.scalar(select(Offer).where(Offer.id == offer_id))
    if not offer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail='Offer not found.')
    db.delete(offer)
    db.commit()
    return {'detail': 'Offer deleted.'}
