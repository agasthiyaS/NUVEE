from datetime import date, datetime
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, Field


OrderStatusType = Literal[
    'Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'
]


class ProfileUpdateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    phone: str | None = Field(default=None, max_length=40)


class AddressCreateRequest(BaseModel):
    label: str = Field(default='Home', min_length=1, max_length=60)
    full_name: str = Field(..., min_length=2, max_length=120)
    phone: str = Field(..., min_length=6, max_length=40)
    street: str = Field(..., min_length=4, max_length=255)
    city: str = Field(..., min_length=2, max_length=100)
    state: str = Field(..., min_length=2, max_length=100)
    postal_code: str = Field(..., min_length=3, max_length=30)
    country: str = Field(default='United States', min_length=2, max_length=100)
    is_default: bool = False


class AddressOut(BaseModel):
    id: UUID
    label: str
    full_name: str
    phone: str
    street: str
    city: str
    state: str
    postal_code: str
    country: str
    is_default: bool


class CartItemCheck(BaseModel):
    product_id: UUID
    size: str
    color_name: str
    quantity: int = Field(..., ge=1, le=20)


class CartValidateRequest(BaseModel):
    items: list[CartItemCheck]


class CartValidatedItem(BaseModel):
    product_id: UUID
    product_name: str
    size: str
    color_name: str
    color_hex: str
    image: str
    unit_price: float
    available_stock: int
    is_available: bool
    requested_quantity: int


class OfferValidateRequest(BaseModel):
    code: str = Field(..., min_length=1, max_length=40)
    subtotal: float = Field(..., ge=0)


class OfferOut(BaseModel):
    id: UUID
    code: str
    title: str
    description: str
    discount_percent: int
    min_order_amount: float
    is_active: bool
    expires_at: date


class OfferCreateRequest(BaseModel):
    code: str = Field(..., min_length=2, max_length=40)
    title: str = Field(..., min_length=2, max_length=120)
    description: str = Field(default='', max_length=500)
    discount_percent: int = Field(..., gt=0, le=90)
    min_order_amount: float = Field(default=0, ge=0)
    expires_at: date


class ShippingAddressInput(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    phone: str = Field(..., min_length=6, max_length=40)
    street: str = Field(..., min_length=4, max_length=255)
    city: str = Field(..., min_length=2, max_length=100)
    state: str = Field(..., min_length=2, max_length=100)
    postal_code: str = Field(..., min_length=3, max_length=30)
    country: str = Field(default='United States', min_length=2, max_length=100)


class OrderCreateRequest(BaseModel):
    items: list[CartItemCheck] = Field(..., min_length=1)
    shipping_address: ShippingAddressInput
    payment_method: str = Field(default='Cash on Delivery', min_length=2, max_length=120)
    promo_code: str | None = Field(default=None, max_length=40)


class OrderItemOut(BaseModel):
    product_id: UUID
    product_name: str
    image: str
    size: str
    color_name: str
    quantity: int
    unit_price: float


class OrderOut(BaseModel):
    id: UUID
    order_number: str
    customer_id: UUID
    customer_name: str
    customer_email: str
    items: list[OrderItemOut]
    subtotal: float
    discount_amount: float
    shipping_fee: float
    total: float
    status: str
    payment_status: str
    payment_method: str
    shipping_address: ShippingAddressInput
    tracking_code: str | None = None
    created_at: datetime
    updated_at: datetime


class OrderStatusUpdateRequest(BaseModel):
    status: OrderStatusType


class AdminCustomerOut(BaseModel):
    id: UUID
    name: str
    email: str
    phone: str | None = None
    is_active: bool
    joined_at: datetime
    order_count: int
    total_spend: float


class AdminCustomerDetailOut(AdminCustomerOut):
    orders: list[OrderOut]


class CustomerStatusUpdateRequest(BaseModel):
    is_active: bool
