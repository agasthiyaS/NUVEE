import logging
import secrets
from datetime import date
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.core.deps import require_customer
from app.models.catalog import Product, ProductColor, ProductVariant
from app.models.order import Offer, Order, OrderItem, WishlistItem
from app.models.user import Address, User
from app.schemas.auth import UserResponse
from app.schemas.order import (
    AddressCreateRequest,
    AddressOut,
    CartValidateRequest,
    CartValidatedItem,
    OfferOut,
    OfferValidateRequest,
    OrderCreateRequest,
    OrderItemOut,
    OrderOut,
    ProfileUpdateRequest,
    ShippingAddressInput,
)
from app.services.email_service import (
    send_admin_order_notification_email,
    send_order_confirmation_email,
)
from app.services.sheets_service import record_order_in_google_sheets

logger = logging.getLogger(__name__)

router = APIRouter(prefix='/api/v1', tags=['Customer Account, Cart & Orders'])


def _discounted_unit_price_cents(price_cents: int, discount_percent: int) -> int:
    if discount_percent and discount_percent > 0:
        return round(price_cents * (1 - discount_percent / 100))
    return price_cents


def serialize_order(order: Order) -> OrderOut:
    addr = order.shipping_address_json or {}
    return OrderOut(
        id=order.id,
        order_number=order.order_number,
        customer_id=order.user_id,
        customer_name=order.user.name if order.user else addr.get('full_name', ''),
        customer_email=order.user.email if order.user else '',
        items=[
            OrderItemOut(
                product_id=item.product_id,
                product_name=item.product_name,
                image=item.image_url,
                size=item.size,
                color_name=item.color_name,
                quantity=item.quantity,
                unit_price=round(item.unit_price_cents / 100, 2),
            )
            for item in order.items
        ],
        subtotal=round(order.subtotal_cents / 100, 2),
        discount_amount=round(order.discount_cents / 100, 2),
        shipping_fee=round(order.shipping_cents / 100, 2),
        total=round(order.total_cents / 100, 2),
        status=order.status,
        payment_status=order.payment_status,
        payment_method=order.payment_method,
        shipping_address=ShippingAddressInput(
            full_name=addr.get('full_name', ''),
            phone=addr.get('phone', ''),
            street=addr.get('street', ''),
            city=addr.get('city', ''),
            state=addr.get('state', ''),
            postal_code=addr.get('postal_code', ''),
            country=addr.get('country', 'United States'),
        ),
        tracking_code=order.tracking_code,
        created_at=order.created_at,
        updated_at=order.updated_at,
    )


# ---------------- Profile ----------------

@router.patch('/account/profile', response_model=UserResponse)
def update_profile(
    payload: ProfileUpdateRequest,
    customer: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    customer.name = payload.name.strip()
    customer.phone = payload.phone.strip() if payload.phone else None
    db.commit()
    db.refresh(customer)
    return UserResponse.from_user(customer)


# ---------------- Addresses ----------------

@router.get('/account/addresses', response_model=list[AddressOut])
def list_addresses(
    customer: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    rows = db.scalars(select(Address).where(Address.user_id == customer.id)).all()
    return [
        AddressOut(
            id=a.id,
            label=a.label,
            full_name=a.full_name,
            phone=a.phone,
            street=a.street,
            city=a.city,
            state=a.state,
            postal_code=a.postal_code,
            country=a.country,
            is_default=a.is_default,
        )
        for a in rows
    ]


@router.post('/account/addresses', response_model=AddressOut, status_code=status.HTTP_201_CREATED)
def add_address(
    payload: AddressCreateRequest,
    customer: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    if payload.is_default:
        existing = db.scalars(select(Address).where(Address.user_id == customer.id)).all()
        for a in existing:
            a.is_default = False

    addr = Address(
        user_id=customer.id,
        label=payload.label.strip(),
        full_name=payload.full_name.strip(),
        phone=payload.phone.strip(),
        street=payload.street.strip(),
        city=payload.city.strip(),
        state=payload.state.strip(),
        postal_code=payload.postal_code.strip(),
        country=payload.country.strip(),
        is_default=payload.is_default,
    )
    db.add(addr)
    db.commit()
    db.refresh(addr)
    return AddressOut(
        id=addr.id,
        label=addr.label,
        full_name=addr.full_name,
        phone=addr.phone,
        street=addr.street,
        city=addr.city,
        state=addr.state,
        postal_code=addr.postal_code,
        country=addr.country,
        is_default=addr.is_default,
    )


@router.delete('/account/addresses/{address_id}')
def delete_address(
    address_id: UUID,
    customer: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    addr = db.scalar(
        select(Address).where(Address.id == address_id, Address.user_id == customer.id)
    )
    if not addr:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail='Address not found.')
    db.delete(addr)
    db.commit()
    return {'detail': 'Address removed.'}


# ---------------- Wishlist ----------------

@router.get('/account/wishlist', response_model=list[UUID])
def get_wishlist(
    customer: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    rows = db.scalars(
        select(WishlistItem.product_id).where(WishlistItem.user_id == customer.id)
    ).all()
    return list(rows)


@router.post('/account/wishlist/{product_id}', response_model=list[UUID])
def add_to_wishlist(
    product_id: UUID,
    customer: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    prod = db.scalar(select(Product).where(Product.id == product_id, Product.is_available.is_(True)))
    if not prod:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail='Product not found.')

    existing = db.scalar(
        select(WishlistItem).where(
            WishlistItem.user_id == customer.id,
            WishlistItem.product_id == product_id,
        )
    )
    if not existing:
        db.add(WishlistItem(user_id=customer.id, product_id=product_id))
        db.commit()

    return list(
        db.scalars(select(WishlistItem.product_id).where(WishlistItem.user_id == customer.id)).all()
    )


@router.delete('/account/wishlist/{product_id}', response_model=list[UUID])
def remove_from_wishlist(
    product_id: UUID,
    customer: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    db.execute(
        delete(WishlistItem).where(
            WishlistItem.user_id == customer.id,
            WishlistItem.product_id == product_id,
        )
    )
    db.commit()
    return list(
        db.scalars(select(WishlistItem.product_id).where(WishlistItem.user_id == customer.id)).all()
    )


# ---------------- Cart & Offer Validation ----------------

@router.post('/cart/validate', response_model=list[CartValidatedItem])
def validate_cart(payload: CartValidateRequest, db: Session = Depends(get_db)):
    validated: list[CartValidatedItem] = []
    for item in payload.items:
        product = db.scalar(
            select(Product)
            .options(selectinload(Product.colors).selectinload(ProductColor.images))
            .where(Product.id == item.product_id)
        )
        if not product or not product.is_available:
            continue

        color = next(
            (c for c in product.colors if c.name.lower() == item.color_name.lower()),
            None,
        )
        if not color:
            continue

        variant = db.scalar(
            select(ProductVariant).where(
                ProductVariant.product_id == product.id,
                ProductVariant.color_id == color.id,
                ProductVariant.size == item.size,
            )
        )
        stock = variant.stock if variant else 0
        unit_cents = _discounted_unit_price_cents(
            product.price_cents, product.discount_percent
        )
        thumb = color.images[0].url if color.images else ''

        validated.append(
            CartValidatedItem(
                product_id=product.id,
                product_name=product.name,
                size=item.size,
                color_name=color.name,
                color_hex=color.hex,
                image=thumb,
                unit_price=round(unit_cents / 100, 2),
                available_stock=stock,
                is_available=bool(product.is_available and stock > 0),
                requested_quantity=min(item.quantity, stock) if stock > 0 else 0,
            )
        )
    return validated


@router.post('/offers/validate', response_model=OfferOut)
def validate_offer(payload: OfferValidateRequest, db: Session = Depends(get_db)):
    code = payload.code.strip().upper()
    offer = db.scalar(
        select(Offer).where(
            func.upper(Offer.code) == code,
            Offer.is_active.is_(True),
            Offer.expires_at >= date.today(),
        )
    )
    if not offer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail='Invalid or expired privilege code.',
        )
    min_dollars = round(offer.min_order_cents / 100, 2)
    if payload.subtotal < min_dollars:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f'Code {offer.code} requires a minimum order of ${min_dollars:.0f}.',
        )
    return OfferOut(
        id=offer.id,
        code=offer.code,
        title=offer.title,
        description=offer.description,
        discount_percent=offer.discount_percent,
        min_order_amount=min_dollars,
        is_active=offer.is_active,
        expires_at=offer.expires_at,
    )


# ---------------- Checkout & Customer Orders ----------------

@router.post('/orders', response_model=OrderOut, status_code=status.HTTP_201_CREATED)
def place_order(
    payload: OrderCreateRequest,
    customer: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    subtotal_cents = 0
    order_items_to_create: list[OrderItem] = []

    for req_item in payload.items:
        product = db.scalar(
            select(Product)
            .options(selectinload(Product.colors).selectinload(ProductColor.images))
            .where(Product.id == req_item.product_id)
        )
        if not product or not product.is_available:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail='One or more selected products are no longer available.',
            )

        color = next(
            (c for c in product.colors if c.name.lower() == req_item.color_name.lower()),
            None,
        )
        if not color or len(color.images) == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f'Colour "{req_item.color_name}" is unavailable for {product.name}.',
            )

        # Lock variant row for atomic stock check & decrement
        variant = db.scalar(
            select(ProductVariant)
            .where(
                ProductVariant.product_id == product.id,
                ProductVariant.color_id == color.id,
                ProductVariant.size == req_item.size,
            )
            .with_for_update()
        )
        if not variant or variant.stock < req_item.quantity:
            avail = variant.stock if variant else 0
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f'Insufficient stock for {product.name} ({color.name}, Size {req_item.size}). Available: {avail}.',
            )

        variant.stock -= req_item.quantity
        unit_cents = _discounted_unit_price_cents(
            product.price_cents, product.discount_percent
        )
        subtotal_cents += unit_cents * req_item.quantity

        order_items_to_create.append(
            OrderItem(
                product_id=product.id,
                variant_id=variant.id,
                product_name=product.name,
                image_url=color.images[0].url,
                size=variant.size,
                color_name=color.name,
                quantity=req_item.quantity,
                unit_price_cents=unit_cents,
            )
        )

    discount_cents = 0
    if payload.promo_code and payload.promo_code.strip():
        code = payload.promo_code.strip().upper()
        offer = db.scalar(
            select(Offer).where(
                func.upper(Offer.code) == code,
                Offer.is_active.is_(True),
                Offer.expires_at >= date.today(),
            )
        )
        if not offer:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail='Invalid or expired promo code.',
            )
        if subtotal_cents < offer.min_order_cents:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f'Promo code {offer.code} minimum order not met.',
            )
        discount_cents = round(subtotal_cents * (offer.discount_percent / 100))

    shipping_cents = 0 if subtotal_cents >= 25000 else 1500
    total_cents = max(0, subtotal_cents - discount_cents + shipping_cents)

    order_number = f"NUV-2026-{secrets.randbelow(9000) + 1000}"
    tracking_code = f"NUVTRK-{secrets.randbelow(900000) + 100000}"
    is_cod = 'cash on delivery' in payload.payment_method.lower()

    order = Order(
        order_number=order_number,
        user_id=customer.id,
        subtotal_cents=subtotal_cents,
        discount_cents=discount_cents,
        shipping_cents=shipping_cents,
        total_cents=total_cents,
        status='Confirmed',
        payment_status='Pending' if is_cod else 'Paid',
        payment_method=payload.payment_method.strip(),
        shipping_address_json=payload.shipping_address.model_dump(),
        tracking_code=tracking_code,
        items=order_items_to_create,
    )
    db.add(order)
    db.commit()

    created = db.scalar(
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.user))
        .where(Order.id == order.id)
    )
    order_out = serialize_order(created)
    order_dict = order_out.model_dump()

    # Post-commit notifications: failures must never roll back a committed order
    try:
        send_order_confirmation_email(order_dict)
    except Exception as exc:
        logger.warning('Customer order email failed for %s: %s', order_out.order_number, type(exc).__name__)

    try:
        send_admin_order_notification_email(order_dict)
    except Exception as exc:
        logger.warning('Admin order email failed for %s: %s', order_out.order_number, type(exc).__name__)

    try:
        record_order_in_google_sheets(order_dict)
    except Exception as exc:
        logger.warning('Google Sheets sync failed for %s: %s', order_out.order_number, type(exc).__name__)

    return order_out


@router.get('/orders/my', response_model=list[OrderOut])
def get_my_orders(
    customer: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    orders = db.scalars(
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.user))
        .where(Order.user_id == customer.id)
        .order_by(Order.created_at.desc())
    ).all()
    return [serialize_order(o) for o in orders]


@router.post('/orders/{order_id}/cancel', response_model=OrderOut)
def cancel_my_order(
    order_id: UUID,
    customer: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    order = db.scalar(
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.user))
        .where(Order.id == order_id, Order.user_id == customer.id)
    )
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail='Order not found.')

    if order.status not in ('Pending', 'Confirmed'):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f'Orders in "{order.status}" status cannot be cancelled directly.',
        )

    for item in order.items:
        if item.variant_id:
            variant = db.scalar(
                select(ProductVariant)
                .where(ProductVariant.id == item.variant_id)
                .with_for_update()
            )
            if variant:
                variant.stock += item.quantity

    order.status = 'Cancelled'
    if order.payment_status == 'Paid':
        order.payment_status = 'Refunded'
    db.commit()
    db.refresh(order)
    return serialize_order(order)
