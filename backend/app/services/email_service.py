"""Resend HTTPS Email API service for OTP verification and order lifecycle notifications.

Uses HTTPS (port 443) via httpx so email delivery works reliably on Render Free
where outbound SMTP ports (25, 465, 587) are blocked.

Never logs API keys, OTP codes, passwords, customer emails/PII, or response bodies.
"""

from decimal import Decimal, ROUND_HALF_UP
import html
import logging

import httpx

from app.core.config import Settings, get_settings

logger = logging.getLogger(__name__)

RESEND_EMAILS_ENDPOINT = 'https://api.resend.com/emails'
RESEND_TIMEOUT_SECONDS = 15.0


class EmailDeliveryError(RuntimeError):
    """Raised when the Resend HTTPS API rejects or fails to process an email request."""


def _format_from_header(cfg: Settings) -> str:
    from_addr = (cfg.resend_from_email or '').strip()
    if '<' in from_addr and '>' in from_addr:
        return from_addr
    from_name = (cfg.resend_from_name or cfg.smtp_from_name or 'NUVEE').strip()
    return f'{from_name} <{from_addr}>' if from_name else from_addr


def _send_resend_email(
    to_email: str,
    subject: str,
    plain_body: str,
    html_body: str | None = None,
    settings: Settings | None = None,
) -> bool:
    cfg = settings or get_settings()
    api_key = (cfg.resend_api_key or '').strip()
    from_addr = (cfg.resend_from_email or '').strip()

    if not api_key or not from_addr:
        logger.warning('Resend email API is not configured; skipping email dispatch (subject: %s).', subject)
        return False

    payload: dict = {
        'from': _format_from_header(cfg),
        'to': [to_email],
        'subject': subject,
        'text': plain_body,
    }
    if html_body:
        payload['html'] = html_body

    headers = {
        'Authorization': f'Bearer {api_key}',
        'Content-Type': 'application/json',
    }

    try:
        with httpx.Client(timeout=RESEND_TIMEOUT_SECONDS) as client:
            response = client.post(RESEND_EMAILS_ENDPOINT, json=payload, headers=headers)
    except httpx.TimeoutException as exc:
        logger.error('Resend API request timed out (subject: %s).', subject)
        raise EmailDeliveryError('Email service request timed out.') from exc
    except httpx.HTTPError as exc:
        logger.error('Resend API network error (%s; subject: %s).', type(exc).__name__, subject)
        raise EmailDeliveryError('Unable to connect to email service.') from exc

    if response.status_code not in (200, 201, 202):
        logger.error(
            'Resend API rejected email (HTTP %s; subject: %s).',
            response.status_code,
            subject,
        )
        raise EmailDeliveryError(f'Email service returned HTTP {response.status_code}.')

    return True


def _format_currency(amount: float | int | Decimal) -> str:
    value = Decimal(str(amount)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
    return f'${value:,.2f}'


def _line_item_subtotal(unit_price: float | int | Decimal, quantity: int) -> Decimal:
    unit = Decimal(str(unit_price)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
    return (unit * int(quantity)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)


def _format_order_items_text(items: list[dict]) -> str:
    lines = []
    for item in items:
        qty = int(item['quantity'])
        unit_fmt = _format_currency(item['unit_price'])
        sub_fmt = _format_currency(_line_item_subtotal(item['unit_price'], qty))
        lines.append(
            f"- {item['product_name']} ({item['color_name']}, Size {item['size']})\n"
            f"  {unit_fmt} × {qty} = {sub_fmt}"
        )
    return '\n'.join(lines)


def _format_order_items_html(items: list[dict]) -> str:
    rows = []
    for item in items:
        qty = int(item['quantity'])
        unit_fmt = _format_currency(item['unit_price'])
        sub_fmt = _format_currency(_line_item_subtotal(item['unit_price'], qty))
        safe_name = html.escape(str(item['product_name']))
        safe_color = html.escape(str(item['color_name']))
        safe_size = html.escape(str(item['size']))
        rows.append(
            f"<tr>"
            f"<td style='padding:10px 0;border-bottom:1px solid #4D1315;'>"
            f"<div style='font-size:13px;color:#F5E8D0;'>{safe_name} ({safe_color}, Size {safe_size})</div>"
            f"<div style='font-size:12px;color:#d8c9b0;margin-top:3px;'>{unit_fmt} &times; {qty}</div>"
            f"</td>"
            f"<td style='padding:10px 0;border-bottom:1px solid #4D1315;text-align:right;vertical-align:bottom;font-size:13px;color:#F5E8D0;white-space:nowrap;'>"
            f"<strong>{sub_fmt}</strong>"
            f"</td>"
            f"</tr>"
        )
    return ''.join(rows)


def _brand_shell(title: str, inner_html: str) -> str:
    safe_title = html.escape(title)
    return f"""
    <div style="background:#300008;color:#F5E8D0;padding:32px;font-family:Georgia,serif;max-width:560px;margin:0 auto;">
      <h1 style="letter-spacing:0.28em;font-size:24px;margin:0 0 6px;">NUVEE</h1>
      <p style="font-size:10px;letter-spacing:0.24em;text-transform:uppercase;color:#c9b89c;margin:0 0 24px;">
        {safe_title}
      </p>
      {inner_html}
      <p style="font-size:11px;letter-spacing:0.18em;margin-top:28px;color:#c9b89c;border-top:1px solid #4D1315;padding-top:16px;">
        STEP INTO YOUR STYLE.
      </p>
    </div>
    """


def send_registration_otp_email(
    to_email: str,
    name: str,
    otp_code: str,
    expire_minutes: int = 5,
    settings: Settings | None = None,
) -> bool:
    subject = 'Your NUVEE Verification Code'
    plain_body = (
        f'Hello {name},\n\n'
        f'Use the verification code below to complete your NUVEE account registration:\n\n'
        f'    {otp_code}\n\n'
        f'This code expires in {expire_minutes} minutes and can only be used once.\n'
        f'If you did not request this, you can safely ignore this email.\n\n'
        f'— NUVEE\nStep Into Your Style.'
    )
    safe_name = html.escape(str(name))
    safe_otp = html.escape(str(otp_code))
    inner = f"""
      <p style="font-size:14px;line-height:1.6;">Hello {safe_name},</p>
      <p style="font-size:14px;line-height:1.6;">
        Use this verification code to complete your NUVEE account registration:
      </p>
      <div style="margin:24px 0;padding:18px;border:1px solid #F5E8D0;text-align:center;font-size:28px;letter-spacing:0.35em;font-weight:bold;">
        {safe_otp}
      </div>
      <p style="font-size:12px;color:#d8c9b0;line-height:1.6;">
        This code expires in {int(expire_minutes)} minutes and can only be used once.<br />
        If you did not request this, you may safely ignore this email.
      </p>
    """
    return _send_resend_email(
        to_email,
        subject,
        plain_body,
        _brand_shell('Email Verification', inner),
        settings=settings,
    )


def send_order_confirmation_email(
    order_data: dict,
    settings: Settings | None = None,
) -> bool:
    to_email = order_data.get('customer_email', '').strip()
    if not to_email:
        return False

    order_number = order_data['order_number']
    customer_name = order_data.get('customer_name', 'Client')
    order_date = str(order_data.get('created_at', ''))
    items = order_data.get('items', [])
    items_text = _format_order_items_text(items)
    addr = order_data.get('shipping_address', {})
    addr_line = (
        f"{addr.get('full_name', '')}\n"
        f"{addr.get('street', '')}\n"
        f"{addr.get('city', '')}, {addr.get('state', '')} {addr.get('postal_code', '')}\n"
        f"{addr.get('country', '')}\n"
        f"Phone: {addr.get('phone', '')}"
    )

    subtotal_fmt = _format_currency(order_data.get('subtotal', 0))
    discount_val = Decimal(str(order_data.get('discount_amount', 0)))
    discount_fmt = _format_currency(discount_val)
    shipping_fmt = _format_currency(order_data.get('shipping_fee', 0))
    total_fmt = _format_currency(order_data.get('total', 0))

    subject = f'NUVEE Order Confirmation — {order_number}'
    plain_body = (
        f'Hello {customer_name},\n\n'
        f'Thank you for your order with NUVEE. Your order has been confirmed.\n\n'
        f'Order ID: {order_number}\n'
        f'Order Date: {order_date}\n'
        f'Status: {order_data.get("status", "Confirmed")}\n'
        f'Payment Method: {order_data.get("payment_method", "")}\n\n'
        f'Items:\n{items_text}\n\n'
        f'Subtotal: {subtotal_fmt}\n'
        f'Discount: -{discount_fmt}\n'
        f'Shipping: {shipping_fmt}\n'
        f'Grand Total: {total_fmt}\n\n'
        f'Shipping Address:\n{addr_line}\n\n'
        f'— NUVEE\nStep Into Your Style.'
    )

    safe_customer_name = html.escape(str(customer_name))
    safe_order_number = html.escape(str(order_number))
    safe_order_date = html.escape(order_date)
    safe_status = html.escape(str(order_data.get('status', 'Confirmed')))
    safe_payment = html.escape(str(order_data.get('payment_method', '')))
    safe_addr_summary = ', '.join(
        html.escape(str(addr.get(k, '')))
        for k in ('street', 'city', 'state', 'postal_code', 'country')
        if addr.get(k)
    )
    discount_row_html = (
        f"<tr><td style='padding:3px 0;color:#d8c9b0;'>Discount</td>"
        f"<td style='padding:3px 0;text-align:right;color:#d8c9b0;'>-{discount_fmt}</td></tr>"
        if discount_val > 0
        else ''
    )
    inner = f"""
      <p style="font-size:14px;line-height:1.6;">Hello {safe_customer_name}, thank you for your order.</p>
      <p style="font-size:12px;color:#d8c9b0;line-height:1.7;">
        Order ID: <strong>{safe_order_number}</strong><br />
        Order Date: {safe_order_date}<br />
        Status: {safe_status}
      </p>
      <table style="width:100%;border-collapse:collapse;margin:18px 0;font-size:13px;">
        {_format_order_items_html(items)}
      </table>
      <table style="width:100%;border-collapse:collapse;margin:12px 0;font-size:12px;">
        <tr>
          <td style="padding:3px 0;color:#d8c9b0;">Subtotal</td>
          <td style="padding:3px 0;text-align:right;color:#d8c9b0;">{subtotal_fmt}</td>
        </tr>
        {discount_row_html}
        <tr>
          <td style="padding:3px 0;color:#d8c9b0;">Shipping</td>
          <td style="padding:3px 0;text-align:right;color:#d8c9b0;">{shipping_fmt}</td>
        </tr>
        <tr>
          <td style="padding:10px 0 0;border-top:1px solid #4D1315;font-size:15px;color:#F5E8D0;"><strong>Grand Total</strong></td>
          <td style="padding:10px 0 0;border-top:1px solid #4D1315;text-align:right;font-size:15px;color:#F5E8D0;"><strong>{total_fmt}</strong></td>
        </tr>
      </table>
      <p style="font-size:12px;color:#d8c9b0;line-height:1.6;margin-top:20px;">
        <strong>Payment Method:</strong> {safe_payment}<br />
        <strong>Shipping Address:</strong> {safe_addr_summary}
      </p>
    """
    return _send_resend_email(
        to_email,
        subject,
        plain_body,
        _brand_shell('Order Confirmed', inner),
        settings=settings,
    )


def send_order_shipped_email(
    order_data: dict,
    settings: Settings | None = None,
) -> bool:
    to_email = order_data.get('customer_email', '').strip()
    if not to_email:
        return False

    order_number = order_data['order_number']
    customer_name = order_data.get('customer_name', 'Client')
    items = order_data.get('items', [])
    items_text = _format_order_items_text(items)
    tracking_code = (order_data.get('tracking_code') or '').strip()
    tracking_url = (order_data.get('tracking_url') or '').strip()

    tracking_text = ''
    if tracking_code:
        tracking_text += f'Tracking Number: {tracking_code}\n'
    if tracking_url:
        tracking_text += f'Track Your Order: {tracking_url}\n'

    subject = f'Your NUVEE Order Has Shipped — {order_number}'
    plain_body = (
        f'Hello {customer_name},\n\n'
        f'Good news — your NUVEE order is on its way.\n\n'
        f'Order ID: {order_number}\n'
        f'Shipping Status: Shipped\n'
        f'{tracking_text}\n'
        f'Items Shipped:\n{items_text}\n\n'
        f'— NUVEE\nStep Into Your Style.'
    )

    safe_customer_name = html.escape(str(customer_name))
    safe_order_number = html.escape(str(order_number))
    tracking_html = ''
    if tracking_code or tracking_url:
        parts = []
        if tracking_code:
            parts.append(f'<strong>Tracking Number:</strong> {html.escape(tracking_code)}')
        if tracking_url and tracking_url.startswith(('http://', 'https://')):
            safe_url = html.escape(tracking_url, quote=True)
            parts.append(
                f'<strong>Track Package:</strong> <a href="{safe_url}" style="color:#F5E8D0;text-decoration:underline;">{safe_url}</a>'
            )
        tracking_html = (
            '<div style="margin:18px 0;padding:14px;border:1px solid #4D1315;font-size:12px;line-height:1.8;">'
            + '<br />'.join(parts)
            + '</div>'
        )

    inner = f"""
      <p style="font-size:14px;line-height:1.6;">Hello {safe_customer_name},</p>
      <p style="font-size:14px;line-height:1.6;">
        Your order <strong>{safe_order_number}</strong> has been dispatched from the NUVEE atelier and is now in transit.
      </p>
      <p style="font-size:12px;color:#d8c9b0;">Shipping Status: <strong>Shipped</strong></p>
      {tracking_html}
      <table style="width:100%;border-collapse:collapse;margin:18px 0;font-size:13px;">
        {_format_order_items_html(items)}
      </table>
    """
    return _send_resend_email(
        to_email,
        subject,
        plain_body,
        _brand_shell('Order Shipped', inner),
        settings=settings,
    )


def send_order_delivered_email(
    order_data: dict,
    settings: Settings | None = None,
) -> bool:
    to_email = order_data.get('customer_email', '').strip()
    if not to_email:
        return False

    order_number = order_data['order_number']
    customer_name = order_data.get('customer_name', 'Client')
    items = order_data.get('items', [])
    items_text = _format_order_items_text(items)

    subject = f'Your NUVEE Order Has Been Delivered — {order_number}'
    plain_body = (
        f'Hello {customer_name},\n\n'
        f'Your NUVEE order {order_number} has been delivered.\n'
        f'We hope you enjoy stepping into your new pair.\n\n'
        f'Items Delivered:\n{items_text}\n\n'
        f'— NUVEE\nStep Into Your Style.'
    )

    safe_customer_name = html.escape(str(customer_name))
    safe_order_number = html.escape(str(order_number))
    inner = f"""
      <p style="font-size:14px;line-height:1.6;">Hello {safe_customer_name},</p>
      <p style="font-size:14px;line-height:1.6;">
        Your order <strong>{safe_order_number}</strong> has been marked as <strong>Delivered</strong>.
      </p>
      <p style="font-size:13px;color:#d8c9b0;line-height:1.6;">
        Thank you for choosing NUVEE. We hope you enjoy wearing your new footwear.
      </p>
      <table style="width:100%;border-collapse:collapse;margin:18px 0;font-size:13px;">
        {_format_order_items_html(items)}
      </table>
    """
    return _send_resend_email(
        to_email,
        subject,
        plain_body,
        _brand_shell('Order Delivered', inner),
        settings=settings,
    )


def send_admin_order_notification_email(
    order_data: dict,
    settings: Settings | None = None,
) -> bool:
    cfg = settings or get_settings()
    admin_email = (cfg.admin_notification_email or '').strip()
    if not admin_email:
        logger.warning('ADMIN_NOTIFICATION_EMAIL is not configured; skipping admin order notification.')
        return False

    order_number = order_data['order_number']
    items_text = _format_order_items_text(order_data.get('items', []))
    addr = order_data.get('shipping_address', {})

    total_fmt = _format_currency(order_data.get('total', 0))
    subject = f'[NUVEE Admin] New Order {order_number} — {total_fmt}'
    plain_body = (
        f'A new order has been placed on NUVEE.\n\n'
        f'Order Number: {order_number}\n'
        f'Customer: {order_data.get("customer_name", "")} ({order_data.get("customer_email", "")})\n'
        f'Phone: {addr.get("phone", "")}\n'
        f'Payment Method: {order_data.get("payment_method", "")}\n'
        f'Status: {order_data.get("status", "Confirmed")}\n\n'
        f'Items:\n{items_text}\n\n'
        f'Grand Total: {total_fmt}\n\n'
        f'Shipping Address:\n'
        f'{addr.get("full_name", "")}, {addr.get("street", "")}, '
        f'{addr.get("city", "")}, {addr.get("state", "")} {addr.get("postal_code", "")}, {addr.get("country", "")}\n'
    )
    return _send_resend_email(admin_email, subject, plain_body, settings=cfg)
