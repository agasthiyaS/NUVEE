from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.catalog import Category, Product
from app.schemas.catalog import CategoryOut, ProductOut
from app.services.catalog_serializer import product_load_options, serialize_product

router = APIRouter(prefix='/api/v1', tags=['Storefront Catalog'])


@router.get('/categories', response_model=list[CategoryOut])
def list_public_categories(db: Session = Depends(get_db)):
    categories = db.scalars(
        select(Category)
        .where(Category.is_active.is_(True))
        .order_by(Category.segment, Category.name)
    ).all()
    return [
        CategoryOut(
            id=c.id,
            name=c.name,
            segment=c.segment,
            description=c.description,
            image=c.image_url,
            is_active=c.is_active,
        )
        for c in categories
    ]


@router.get('/products', response_model=list[ProductOut])
def list_public_products(
    segment: str | None = Query(default=None),
    category: str | None = Query(default=None),
    search: str | None = Query(default=None),
    new_only: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Product)
        .options(*product_load_options())
        .where(Product.is_available.is_(True))
        .order_by(Product.created_at.desc())
    )
    if segment and segment != 'All':
        stmt = stmt.where(Product.segment == segment)
    if new_only:
        stmt = stmt.where(Product.is_new_arrival.is_(True))

    products = db.scalars(stmt).all()
    result: list[ProductOut] = []
    q = search.strip().lower() if search else ''

    for p in products:
        out = serialize_product(p)
        if category and category != 'All' and out.category != category:
            continue
        if q:
            haystack = f'{out.name} {out.category} {out.collection} {out.description}'.lower()
            if q not in haystack:
                continue
        result.append(out)

    return result


@router.get('/products/{product_id}', response_model=ProductOut)
def get_public_product(product_id: UUID, db: Session = Depends(get_db)):
    product = db.scalar(
        select(Product)
        .options(*product_load_options())
        .where(Product.id == product_id, Product.is_available.is_(True))
    )
    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail='Product not found.',
        )
    return serialize_product(product)
