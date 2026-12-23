import uuid
from uuid import UUID
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_admin
from app.models.catalog import Product, ProductColor, ProductImage, ProductVariant
from app.models.user import User
from app.schemas.catalog import (
    ColorCreateRequest,
    ColorUpdateRequest,
    ImageReorderRequest,
    ProductOut,
    VariantSizeAddRequest,
    VariantStockUpdateRequest,
)
from app.services.catalog_serializer import product_load_options, serialize_product
from app.services.storage_service import (
    StorageError,
    build_object_path,
    delete_image,
    upload_image,
)

router = APIRouter(prefix='/api/v1/admin', tags=['Admin Variants & Images'])

ALLOWED_IMAGE_TYPES = {
    'image/jpeg': '.jpg',
    'image/jpg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
}
MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB


def _is_valid_image_bytes(data: bytes) -> bool:
    if data.startswith(b'\xff\xd8\xff'):
        return True  # JPEG
    if data.startswith(b'\x89PNG\r\n\x1a\n'):
        return True  # PNG
    if len(data) >= 12 and data[:4] == b'RIFF' and data[8:12] == b'WEBP':
        return True  # WEBP
    return False


def _get_serialized_product(db: Session, product_id: UUID) -> ProductOut:
    product = db.scalar(
        select(Product).options(*product_load_options()).where(Product.id == product_id)
    )
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail='Product not found.')
    return serialize_product(product)


@router.post('/products/{product_id}/colors', response_model=ProductOut, status_code=status.HTTP_201_CREATED)
def add_product_color(
    product_id: UUID,
    payload: ColorCreateRequest,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    product = db.scalar(select(Product).where(Product.id == product_id))
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail='Product not found.')

    name_clean = payload.name.strip()
    dup = db.scalar(
        select(ProductColor).where(
            ProductColor.product_id == product_id,
            func.lower(ProductColor.name) == name_clean.lower(),
        )
    )
    if dup:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f'Colour "{name_clean}" already exists on this product.',
        )

    existing_count = db.scalar(
        select(func.count(ProductColor.id)).where(ProductColor.product_id == product_id)
    ) or 0

    color = ProductColor(
        product_id=product_id,
        name=name_clean,
        hex=payload.hex.strip(),
        sort_order=int(existing_count),
    )
    db.add(color)
    db.flush()

    for size in payload.sizes:
        s_clean = size.strip()
        if s_clean:
            db.add(
                ProductVariant(
                    product_id=product_id,
                    color_id=color.id,
                    size=s_clean,
                    stock=payload.default_stock,
                )
            )

    db.commit()
    return _get_serialized_product(db, product_id)


@router.patch('/colors/{color_id}', response_model=ProductOut)
def update_product_color(
    color_id: UUID,
    payload: ColorUpdateRequest,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    color = db.scalar(select(ProductColor).where(ProductColor.id == color_id))
    if not color:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail='Colour variant not found.')

    if payload.name is not None:
        name_clean = payload.name.strip()
        dup = db.scalar(
            select(ProductColor).where(
                ProductColor.product_id == color.product_id,
                func.lower(ProductColor.name) == name_clean.lower(),
                ProductColor.id != color_id,
            )
        )
        if dup:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f'Colour "{name_clean}" already exists on this product.',
            )
        color.name = name_clean

    if payload.hex is not None:
        color.hex = payload.hex.strip()

    db.commit()
    return _get_serialized_product(db, color.product_id)


@router.delete('/colors/{color_id}', response_model=ProductOut)
def delete_product_color(
    color_id: UUID,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    color = db.scalar(select(ProductColor).where(ProductColor.id == color_id))
    if not color:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail='Colour variant not found.')

    product_id = color.product_id
    color_image_urls = [
        img.url
        for img in db.scalars(select(ProductImage).where(ProductImage.color_id == color_id)).all()
    ]
    for url in color_image_urls:
        try:
            delete_image(url)
        except StorageError as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=str(exc),
            ) from exc

    db.delete(color)
    db.commit()
    return _get_serialized_product(db, product_id)


@router.post('/colors/{color_id}/sizes', response_model=ProductOut, status_code=status.HTTP_201_CREATED)
def add_size_to_color(
    color_id: UUID,
    payload: VariantSizeAddRequest,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    color = db.scalar(select(ProductColor).where(ProductColor.id == color_id))
    if not color:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail='Colour variant not found.')

    size_clean = payload.size.strip()
    existing = db.scalar(
        select(ProductVariant).where(
            ProductVariant.color_id == color_id,
            ProductVariant.size == size_clean,
        )
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f'Size "{size_clean}" already exists for {color.name}.',
        )

    db.add(
        ProductVariant(
            product_id=color.product_id,
            color_id=color_id,
            size=size_clean,
            stock=payload.stock,
        )
    )
    db.commit()
    return _get_serialized_product(db, color.product_id)


@router.patch('/variants/{variant_id}', response_model=ProductOut)
def update_variant_stock(
    variant_id: UUID,
    payload: VariantStockUpdateRequest,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    variant = db.scalar(select(ProductVariant).where(ProductVariant.id == variant_id))
    if not variant:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail='Size variant not found.')

    variant.stock = payload.stock
    db.commit()
    return _get_serialized_product(db, variant.product_id)


@router.delete('/variants/{variant_id}', response_model=ProductOut)
def delete_variant(
    variant_id: UUID,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    variant = db.scalar(select(ProductVariant).where(ProductVariant.id == variant_id))
    if not variant:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail='Size variant not found.')

    product_id = variant.product_id
    db.delete(variant)
    db.commit()
    return _get_serialized_product(db, product_id)


@router.post('/colors/{color_id}/images', response_model=ProductOut, status_code=status.HTTP_201_CREATED)
async def upload_color_images(
    color_id: UUID,
    files: list[UploadFile] = File(...),
    view_type: str = Form(default='side'),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    color = db.scalar(select(ProductColor).where(ProductColor.id == color_id))
    if not color:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail='Colour variant not found.')

    if not files:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail='No image files provided.')

    # Validate all files before uploading any bytes to storage
    validated_uploads: list[tuple[bytes, str, str]] = []
    for upload in files:
        content_type = (upload.content_type or '').lower()
        if content_type not in ALLOWED_IMAGE_TYPES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f'Unsupported image type "{content_type}". Allowed: JPEG, PNG, WEBP.',
            )
        data = await upload.read()
        if len(data) == 0 or len(data) > MAX_IMAGE_BYTES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail='Image file must be between 1 byte and 5 MB.',
            )
        if not _is_valid_image_bytes(data):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail='File content is not a valid JPEG, PNG, or WEBP image.',
            )
        validated_uploads.append((data, content_type, ALLOWED_IMAGE_TYPES[content_type]))

    current_max_order = db.scalar(
        select(func.coalesce(func.max(ProductImage.sort_order), -1)).where(
            ProductImage.color_id == color_id
        )
    )
    next_order = int(current_max_order) + 1

    uploaded_urls: list[str] = []
    try:
        for data, content_type, ext in validated_uploads:
            filename = f'{uuid.uuid4().hex}{ext}'
            object_path = build_object_path(color.product_id, color.id, filename)
            public_url = upload_image(data, object_path, content_type)
            uploaded_urls.append(public_url)
            db.add(
                ProductImage(
                    color_id=color_id,
                    url=public_url,
                    view_type=view_type.strip() or 'side',
                    sort_order=next_order,
                )
            )
            next_order += 1
        db.commit()
    except StorageError as exc:
        db.rollback()
        for url in uploaded_urls:
            try:
                delete_image(url)
            except StorageError:
                pass
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    return _get_serialized_product(db, color.product_id)


@router.patch('/colors/{color_id}/images/reorder', response_model=ProductOut)
def reorder_color_images(
    color_id: UUID,
    payload: ImageReorderRequest,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    color = db.scalar(select(ProductColor).where(ProductColor.id == color_id))
    if not color:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail='Colour variant not found.')

    images = db.scalars(
        select(ProductImage).where(ProductImage.color_id == color_id)
    ).all()
    img_map = {img.id: img for img in images}

    order_idx = 0
    for img_id in payload.image_ids:
        if img_id in img_map:
            img_map[img_id].sort_order = order_idx
            order_idx += 1

    for img in images:
        if img.id not in payload.image_ids:
            img.sort_order = order_idx
            order_idx += 1

    db.commit()
    return _get_serialized_product(db, color.product_id)


@router.delete('/images/{image_id}', response_model=ProductOut)
def delete_color_image(
    image_id: UUID,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    img = db.scalar(select(ProductImage).where(ProductImage.id == image_id))
    if not img:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail='Image not found.')

    color = db.scalar(select(ProductColor).where(ProductColor.id == img.color_id))
    product_id = color.product_id if color else None

    # Remove stored object from Supabase Storage or local uploads directory
    try:
        delete_image(img.url)
    except StorageError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    db.delete(img)
    db.commit()
    if not product_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail='Parent product not found.')
    return _get_serialized_product(db, product_id)
