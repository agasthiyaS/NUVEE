import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base


class Category(Base):
    __tablename__ = 'categories'

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    segment: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    description: Mapped[str] = mapped_column(Text, nullable=False, default='')
    image_url: Mapped[str] = mapped_column(String(500), nullable=False, default='')
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    products: Mapped[list['Product']] = relationship(back_populates='category')

    __table_args__ = (
        UniqueConstraint('name', 'segment', name='uq_categories_name_segment'),
    )


class Product(Base):
    __tablename__ = 'products'

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    sku: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    subtitle: Mapped[str] = mapped_column(String(200), nullable=False, default='')
    segment: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    category_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey('categories.id', ondelete='RESTRICT'), nullable=False, index=True
    )
    collection: Mapped[str] = mapped_column(String(120), nullable=False, default='Atelier Essentials')
    description: Mapped[str] = mapped_column(Text, nullable=False, default='')
    materials: Mapped[str] = mapped_column(Text, nullable=False, default='')
    price_cents: Mapped[int] = mapped_column(Integer, nullable=False)
    discount_percent: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_available: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    is_new_arrival: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_trending: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_best_seller: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    category: Mapped['Category'] = relationship(back_populates='products')
    colors: Mapped[list['ProductColor']] = relationship(
        back_populates='product', cascade='all, delete-orphan', order_by='ProductColor.sort_order'
    )
    variants: Mapped[list['ProductVariant']] = relationship(
        back_populates='product', cascade='all, delete-orphan'
    )

    __table_args__ = (
        CheckConstraint('price_cents > 0', name='ck_products_price_positive'),
        CheckConstraint('discount_percent >= 0 AND discount_percent <= 90', name='ck_products_discount_range'),
    )


class ProductColor(Base):
    __tablename__ = 'product_colors'

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    product_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey('products.id', ondelete='CASCADE'), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(60), nullable=False)
    hex: Mapped[str] = mapped_column(String(16), nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    product: Mapped['Product'] = relationship(back_populates='colors')
    images: Mapped[list['ProductImage']] = relationship(
        back_populates='color', cascade='all, delete-orphan', order_by='ProductImage.sort_order'
    )
    variants: Mapped[list['ProductVariant']] = relationship(
        back_populates='color', cascade='all, delete-orphan'
    )

    __table_args__ = (
        UniqueConstraint('product_id', 'name', name='uq_product_colors_product_name'),
    )


class ProductImage(Base):
    __tablename__ = 'product_images'

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    color_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey('product_colors.id', ondelete='CASCADE'), nullable=False, index=True
    )
    url: Mapped[str] = mapped_column(String(500), nullable=False)
    view_type: Mapped[str] = mapped_column(String(30), nullable=False, default='side')
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    color: Mapped['ProductColor'] = relationship(back_populates='images')


class ProductVariant(Base):
    __tablename__ = 'product_variants'

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    product_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey('products.id', ondelete='CASCADE'), nullable=False, index=True
    )
    color_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey('product_colors.id', ondelete='CASCADE'), nullable=False, index=True
    )
    size: Mapped[str] = mapped_column(String(20), nullable=False)
    stock: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    product: Mapped['Product'] = relationship(back_populates='variants')
    color: Mapped['ProductColor'] = relationship(back_populates='variants')

    __table_args__ = (
        UniqueConstraint('color_id', 'size', name='uq_product_variants_color_size'),
        CheckConstraint('stock >= 0', name='ck_product_variants_stock_non_negative'),
    )
