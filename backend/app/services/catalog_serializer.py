from sqlalchemy.orm import selectinload
from app.models.catalog import Product, ProductColor, ProductVariant
from app.schemas.catalog import (
    ProductColorOut,
    ProductImageOut,
    ProductOut,
    ProductVariantOut,
)


def product_load_options():
    return [
        selectinload(Product.category),
        selectinload(Product.colors).selectinload(ProductColor.images),
        selectinload(Product.variants).selectinload(ProductVariant.color),
    ]


def serialize_product(product: Product) -> ProductOut:
    price_dollars = round(product.price_cents / 100, 2)
    discount_pct = product.discount_percent or 0
    discount_price = (
        round(price_dollars * (1 - discount_pct / 100), 2)
        if discount_pct > 0
        else None
    )

    colors_out: list[ProductColorOut] = []
    all_images: list[str] = []
    for c in product.colors:
        imgs = [img.url for img in c.images]
        img_items = [
            ProductImageOut(
                id=img.id,
                url=img.url,
                view_type=img.view_type,
                sort_order=img.sort_order,
            )
            for img in c.images
        ]
        all_images.extend(imgs)
        colors_out.append(
            ProductColorOut(
                id=c.id,
                name=c.name,
                hex=c.hex,
                images=imgs,
                image_items=img_items,
            )
        )

    variants_out: list[ProductVariantOut] = []
    sizes_seen: list[str] = []
    total_stock = 0
    for v in product.variants:
        total_stock += v.stock
        if v.size not in sizes_seen:
            sizes_seen.append(v.size)
        variants_out.append(
            ProductVariantOut(
                id=v.id,
                size=v.size,
                color_name=v.color.name if v.color else '',
                color_hex=v.color.hex if v.color else '#300008',
                stock=v.stock,
            )
        )

    return ProductOut(
        id=product.id,
        sku=product.sku,
        name=product.name,
        subtitle=product.subtitle,
        segment=product.segment,
        category=product.category.name if product.category else '',
        collection=product.collection,
        description=product.description,
        materials=product.materials,
        price=price_dollars,
        discount_percent=discount_pct,
        discount_price=discount_price,
        images=all_images,
        colors=colors_out,
        sizes=sizes_seen,
        variants=variants_out,
        total_stock=total_stock,
        is_available=product.is_available,
        is_new_arrival=product.is_new_arrival,
        is_trending=product.is_trending,
        is_best_seller=product.is_best_seller,
        created_at=product.created_at,
    )
