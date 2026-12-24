"""Google Apps Script Web App client for recording and updating NUVEE orders in Google Sheets.

Failures are handled safely so a committed order or status update is never reversed.
Never logs secrets or customer PII.
"""

import logging
import httpx

from app.core.config import Settings, get_settings

logger = logging.getLogger(__name__)

VALID_ORDER_STATUSES = {
    'Pending',
    'Confirmed',
    'Processing',
    'Shipped',
    'Out for Delivery',
    'Delivered',
    'Cancelled',
    'Returned',
    'Refunded',
}


def build_sheet_order_payload(order_data: dict, shared_secret: str) -> dict:
    addr = order_data.get('shipping_address', {})
    product_details = '; '.join(
        f"{item['product_name']} ({item['color_name']}, Size {item['size']}) x{item['quantity']}"
        for item in order_data.get('items', [])
    )
    return {
        'secret': shared_secret,
        'order_id': order_data.get('order_number', ''),
        'customer_name': order_data.get('customer_name', ''),
        'email': order_data.get('customer_email', ''),
        'phone': addr.get('phone', ''),
        'product_details': product_details,
        'total_amount': f"${order_data.get('total', 0):.2f}",
        'order_date': str(order_data.get('created_at', '')),
        'order_status': order_data.get('status', 'Confirmed'),
    }


def _post_to_sheets(payload: dict, order_number: str, settings: Settings | None = None) -> bool:
    cfg = settings or get_settings()
    webhook_url = cfg.google_sheets_webhook_url.strip()
    shared_secret = cfg.google_sheets_shared_secret.strip()

    if not webhook_url or not shared_secret:
        logger.warning('Google Sheets webhook is not configured; skipping order %s.', order_number)
        return False

    try:
        with httpx.Client(timeout=15.0, follow_redirects=True) as client:
            res = client.post(
                webhook_url,
                json=payload,
                headers={'Content-Type': 'application/json'},
            )
        if res.status_code not in (200, 201):
            logger.warning(
                'Google Sheets webhook returned HTTP %s for order %s.',
                res.status_code,
                order_number,
            )
            return False

        try:
            body = res.json()
        except ValueError:
            logger.warning(
                'Google Sheets webhook returned non-JSON response for order %s.',
                order_number,
            )
            return False

        if not isinstance(body, dict) or body.get('ok') is not True:
            logger.warning(
                'Google Sheets webhook rejected order %s: %s',
                order_number,
                body.get('error', 'unknown error') if isinstance(body, dict) else 'invalid body',
            )
            return False
        return True
    except httpx.HTTPError as exc:
        logger.warning(
            'Google Sheets webhook error for order %s: %s',
            order_number,
            type(exc).__name__,
        )
        return False


def record_order_in_google_sheets(
    order_data: dict,
    settings: Settings | None = None,
) -> bool:
    """POST a new order row to the Google Apps Script Web App endpoint.

    Returns True when recorded or deduplicated successfully, False when unconfigured or failed.
    Never raises exceptions into checkout flow.
    """
    cfg = settings or get_settings()
    shared_secret = cfg.google_sheets_shared_secret.strip()
    order_number = str(order_data.get('order_number', '')).strip()
    if not cfg.google_sheets_webhook_url.strip() or not shared_secret:
        logger.warning('Google Sheets webhook is not configured; skipping order %s.', order_number)
        return False

    payload = build_sheet_order_payload(order_data, shared_secret)
    return _post_to_sheets(payload, order_number, settings=cfg)


def update_order_status_in_google_sheets(
    order_number: str,
    new_status: str,
    settings: Settings | None = None,
) -> bool:
    """Update only Column H (Order Status) for an existing order row in Google Sheets.

    Never creates duplicate rows and never raises exceptions into admin status updates.
    """
    cfg = settings or get_settings()
    clean_order_number = str(order_number or '').strip()
    clean_status = str(new_status or '').strip()

    if not clean_order_number or clean_status not in VALID_ORDER_STATUSES:
        logger.warning(
            'Invalid Google Sheets status sync request for order %s (%s).',
            clean_order_number,
            clean_status,
        )
        return False

    shared_secret = cfg.google_sheets_shared_secret.strip()
    if not cfg.google_sheets_webhook_url.strip() or not shared_secret:
        logger.warning(
            'Google Sheets webhook is not configured; skipping status sync for order %s.',
            clean_order_number,
        )
        return False

    payload = {
        'secret': shared_secret,
        'action': 'update_status',
        'order_id': clean_order_number,
        'order_status': clean_status,
    }
    return _post_to_sheets(payload, clean_order_number, settings=cfg)
