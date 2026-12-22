from datetime import datetime
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, Field, model_validator


SegmentType = Literal['Men', 'Women', 'Kids']


class CategoryOut(BaseModel):
    id: UUID
    name: str
    segment: str
    description: str
    image: str
    is_active: bool


class CategoryCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    segment: SegmentType
    description: str = Field(default='', max_length=500)
    image: str = Field(default='/images/categories/men-formal.jpg', max_length=500)
    is_active: bool = True


class CategoryUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=100)
    segment: SegmentType | None = None
    description: str | None = Field(default=None, max_length=500)
    image: str | None = Field(default=None, max_length=500)
    is_active: bool | None = None


class ProductImageOut(BaseModel):
    id: UUID
    url: str
    view_type: str
    sort_order: int


class ProductColorOut(BaseModel):
    id: UUID
    name: str
    hex: str
    images: list[str]
    image_items: list[ProductImageOut] = []


class ProductVariantOut(BaseModel):
    id: UUID
    size: str
    color_name: str
    color_hex: str
    stock: int


class ProductOut(BaseModel):
    id: UUID
    sku: str
    name: str
    subtitle: str
    segment: str
    category: str
    collection: str
    description: str
    materials: str
    price: float
    discount_percent: int
    discount_price: float | None = None
    images: list[str]
    colors: list[ProductColorOut]
    sizes: list[str]
    variants: list[ProductVariantOut]
    total_stock: int
    is_available: bool
    is_new_arrival: bool
    is_trending: bool
    is_best_seller: bool
    created_at: datetime


class AdminProductListResponse(BaseModel):
    items: list[ProductOut]
    total: int
    page: int
    page_size: int


class AdminProductCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=160)
    subtitle: str = Field(default='', max_length=200)
    sku: str = Field(..., min_length=2, max_length=64)
    segment: SegmentType
    category: str = Field(..., min_length=2, max_length=100)
    collection: str = Field(default='Atelier Essentials', max_length=120)
    description: str = Field(..., min_length=5, max_length=4000)
    materials: str = Field(default='100% Italian Calfskin', max_length=1000)
    price: float = Field(..., gt=0, le=100000)
    discount_price: float | None = Field(default=None, ge=0)
    discount_percent: int | None = Field(default=None, ge=0, le=90)
    is_available: bool = True
    is_new_arrival: bool = False
    is_trending: bool = False

    @model_validator(mode='after')
    def validate_pricing(self):
        if self.discount_price is not None and self.discount_price >= self.price:
            raise ValueError('Discount price must be less than regular price.')
        return self


class AdminProductUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=160)
    subtitle: str | None = Field(default=None, max_length=200)
    sku: str | None = Field(default=None, min_length=2, max_length=64)
    segment: SegmentType | None = None
    category: str | None = Field(default=None, min_length=2, max_length=100)
    collection: str | None = Field(default=None, max_length=120)
    description: str | None = Field(default=None, min_length=5, max_length=4000)
    materials: str | None = Field(default=None, max_length=1000)
    price: float | None = Field(default=None, gt=0, le=100000)
    discount_price: float | None = Field(default=None, ge=0)
    discount_percent: int | None = Field(default=None, ge=0, le=90)
    is_available: bool | None = None
    is_new_arrival: bool | None = None
    is_trending: bool | None = None


class ColorCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=60)
    hex: str = Field(..., min_length=4, max_length=16)
    sizes: list[str] = Field(default_factory=list)
    default_stock: int = Field(default=0, ge=0)


class ColorUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=60)
    hex: str | None = Field(default=None, min_length=4, max_length=16)


class VariantSizeAddRequest(BaseModel):
    size: str = Field(..., min_length=1, max_length=20)
    stock: int = Field(default=0, ge=0)


class VariantStockUpdateRequest(BaseModel):
    stock: int = Field(..., ge=0)


class ImageReorderRequest(BaseModel):
    image_ids: list[UUID]


class AdminStatsOut(BaseModel):
    total_products: int
    published_products: int
    draft_products: int
    out_of_stock_products: int
    new_arrivals: int
    total_customers: int
    total_orders: int
    pending_orders: int
    completed_orders: int
    total_revenue: float


class DeleteProductResponse(BaseModel):
    deleted: bool
    archived: bool
    detail: str
