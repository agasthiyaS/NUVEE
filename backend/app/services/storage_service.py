"""Product image storage abstraction supporting Supabase Storage and local disk."""

import pathlib
from urllib.parse import quote, unquote
from uuid import UUID

import httpx

from app.core.config import Settings, get_settings


class StorageError(RuntimeError):
    """Raised when an image cannot be persisted or deleted in the configured backend."""


def _ensure_supabase_configured(settings: Settings) -> tuple[str, str, str]:
    base_url = settings.supabase_url.strip().rstrip('/')
    key = settings.supabase_service_role_key.strip()
    bucket = settings.supabase_storage_bucket.strip() or 'nuvee-product-images'
    if not base_url or not key:
        raise StorageError(
            'Supabase Storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.'
        )
    return base_url, key, bucket


def _supabase_headers(service_key: str, content_type: str | None = None) -> dict[str, str]:
    headers = {
        'Authorization': f'Bearer {service_key}',
        'apikey': service_key,
    }
    if content_type:
        headers['Content-Type'] = content_type
    return headers


def build_object_path(product_id: UUID, color_id: UUID, filename: str) -> str:
    return f'products/{product_id}/{color_id}/{filename}'


def build_supabase_public_url(base_url: str, bucket: str, object_path: str) -> str:
    encoded_path = quote(object_path.lstrip('/'), safe='/')
    return f'{base_url.rstrip("/")}/storage/v1/object/public/{bucket}/{encoded_path}'


def extract_supabase_object_path(url: str, bucket: str) -> str | None:
    marker = f'/storage/v1/object/public/{bucket}/'
    idx = url.find(marker)
    if idx == -1:
        return None
    raw_path = url[idx + len(marker) :].split('?', 1)[0]
    return unquote(raw_path).lstrip('/') or None


def upload_image(
    data: bytes,
    object_path: str,
    content_type: str,
    settings: Settings | None = None,
) -> str:
    """Persist raw original image bytes without compression, resizing, or cropping."""
    cfg = settings or get_settings()
    normalized_type = 'image/jpeg' if content_type == 'image/jpg' else content_type

    if cfg.use_supabase_storage:
        base_url, key, bucket = _ensure_supabase_configured(cfg)
        encoded_path = quote(object_path.lstrip('/'), safe='/')
        endpoint = f'{base_url}/storage/v1/object/{bucket}/{encoded_path}'
        headers = _supabase_headers(key, normalized_type)
        headers['x-upsert'] = 'false'
        try:
            with httpx.Client(timeout=30.0) as client:
                res = client.post(endpoint, headers=headers, content=data)
        except httpx.HTTPError as exc:
            raise StorageError(f'Failed to reach Supabase Storage: {exc}') from exc

        if res.status_code not in (200, 201):
            raise StorageError(
                f'Supabase Storage upload failed (HTTP {res.status_code}).'
            )
        return build_supabase_public_url(base_url, bucket, object_path)

    # Local disk fallback for development/tests
    dest_path = pathlib.Path(cfg.upload_dir) / object_path
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    dest_path.write_bytes(data)
    return f'/uploads/{object_path.lstrip("/")}'


def delete_image(url: str, settings: Settings | None = None) -> None:
    """Delete an image object from Supabase Storage or local disk based on its URL."""
    if not url:
        return

    cfg = settings or get_settings()

    # Local disk file
    if url.startswith('/uploads/'):
        rel = url.removeprefix('/uploads/').lstrip('/')
        file_path = pathlib.Path(cfg.upload_dir) / rel
        if file_path.is_file():
            file_path.unlink(missing_ok=True)
        return

    # Supabase Storage public URL
    bucket = cfg.supabase_storage_bucket.strip() or 'nuvee-product-images'
    object_path = extract_supabase_object_path(url, bucket)
    if not object_path:
        # Static storefront image (/images/...) or external URL — leave untouched
        return

    base_url, key, bucket = _ensure_supabase_configured(cfg)
    encoded_path = quote(object_path, safe='/')
    endpoint = f'{base_url}/storage/v1/object/{bucket}/{encoded_path}'
    headers = _supabase_headers(key)
    try:
        with httpx.Client(timeout=30.0) as client:
            res = client.delete(endpoint, headers=headers)
    except httpx.HTTPError as exc:
        raise StorageError(f'Failed to reach Supabase Storage: {exc}') from exc

    if res.status_code not in (200, 204, 404):
        raise StorageError(
            f'Supabase Storage delete failed (HTTP {res.status_code}).'
        )
