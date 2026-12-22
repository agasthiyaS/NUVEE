import { apiRequest } from '@/services/apiClient';
import { Address, Offer, Order, OrderStatus } from '@/types';

interface ApiOrderItem {
  product_id: string;
  product_name: string;
  image: string;
  size: string;
  color_name: string;
  quantity: number;
  unit_price: number;
}

interface ApiOrder {
  id: string;
  order_number: string;
  customer_id: string;
  customer_name: string;
  customer_email: string;
  items: ApiOrderItem[];
  subtotal: number;
  discount_amount: number;
  shipping_fee: number;
  total: number;
  status: OrderStatus;
  payment_status: 'Paid' | 'Pending' | 'Refunded';
  payment_method: string;
  shipping_address: {
    full_name: string;
    phone: string;
    street: string;
    city: string;
    state: string;
    postal_code: string;
    country: string;
  };
  tracking_code?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminCustomerRecord {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  is_active: boolean;
  joined_at: string;
  order_count: number;
  total_spend: number;
}

export interface AdminCustomerDetail extends AdminCustomerRecord {
  orders: Order[];
}

function mapApiOrder(o: ApiOrder): Order {
  return {
    id: o.id,
    orderNumber: o.order_number,
    customerId: o.customer_id,
    customerName: o.customer_name,
    customerEmail: o.customer_email,
    items: o.items.map((i) => ({
      productId: i.product_id,
      productName: i.product_name,
      image: i.image,
      size: i.size,
      colorName: i.color_name,
      quantity: i.quantity,
      unitPrice: i.unit_price,
    })),
    subtotal: o.subtotal,
    discountAmount: o.discount_amount,
    shippingFee: o.shipping_fee,
    total: o.total,
    status: o.status,
    paymentStatus: o.payment_status,
    paymentMethod: o.payment_method,
    shippingAddress: {
      fullName: o.shipping_address.full_name,
      phone: o.shipping_address.phone,
      street: o.shipping_address.street,
      city: o.shipping_address.city,
      state: o.shipping_address.state,
      postalCode: o.shipping_address.postal_code,
      country: o.shipping_address.country,
    },
    trackingCode: o.tracking_code ?? undefined,
    createdAt: o.created_at,
    updatedAt: o.updated_at,
  };
}

export async function validateCartApi(
  items: Array<{ product_id: string; size: string; color_name: string; quantity: number }>
) {
  return apiRequest<
    Array<{
      product_id: string;
      product_name: string;
      size: string;
      color_name: string;
      color_hex: string;
      image: string;
      unit_price: number;
      available_stock: number;
      is_available: boolean;
      requested_quantity: number;
    }>
  >('/cart/validate', {
    method: 'POST',
    body: JSON.stringify({ items }),
  });
}

export async function validateOfferApi(code: string, subtotal: number): Promise<Offer> {
  const res = await apiRequest<{
    id: string;
    code: string;
    title: string;
    description: string;
    discount_percent: number;
    min_order_amount: number;
    is_active: boolean;
    expires_at: string;
  }>('/offers/validate', {
    method: 'POST',
    body: JSON.stringify({ code, subtotal }),
  });
  return {
    id: res.id,
    code: res.code,
    title: res.title,
    description: res.description,
    discountPercent: res.discount_percent,
    minOrderAmount: res.min_order_amount,
    isActive: res.is_active,
    expiresAt: res.expires_at,
  };
}

export async function placeOrderApi(
  token: string,
  payload: {
    items: Array<{ product_id: string; size: string; color_name: string; quantity: number }>;
    shipping_address: {
      full_name: string;
      phone: string;
      street: string;
      city: string;
      state: string;
      postal_code: string;
      country: string;
    };
    payment_method: string;
    promo_code?: string | null;
  }
): Promise<Order> {
  const res = await apiRequest<ApiOrder>('/orders', {
    method: 'POST',
    token,
    body: JSON.stringify(payload),
  });
  return mapApiOrder(res);
}

export async function fetchMyOrdersApi(token: string): Promise<Order[]> {
  const res = await apiRequest<ApiOrder[]>('/orders/my', { token });
  return res.map(mapApiOrder);
}

export async function cancelMyOrderApi(token: string, orderId: string): Promise<Order> {
  const res = await apiRequest<ApiOrder>(`/orders/${orderId}/cancel`, {
    method: 'POST',
    token,
  });
  return mapApiOrder(res);
}

export async function updateProfileApi(
  token: string,
  payload: { name: string; phone?: string }
) {
  return apiRequest<{
    id: string;
    name: string;
    email: string;
    role: 'customer' | 'admin';
    phone?: string | null;
    joined_at: string;
  }>('/account/profile', {
    method: 'PATCH',
    token,
    body: JSON.stringify(payload),
  });
}

export async function fetchAddressesApi(token: string): Promise<Address[]> {
  const rows = await apiRequest<
    Array<{
      id: string;
      label: string;
      full_name: string;
      phone: string;
      street: string;
      city: string;
      state: string;
      postal_code: string;
      country: string;
      is_default: boolean;
    }>
  >('/account/addresses', { token });
  return rows.map((a) => ({
    id: a.id,
    label: a.label,
    fullName: a.full_name,
    phone: a.phone,
    street: a.street,
    city: a.city,
    state: a.state,
    postalCode: a.postal_code,
    country: a.country,
    isDefault: a.is_default,
  }));
}

export async function addAddressApi(
  token: string,
  payload: {
    label: string;
    full_name: string;
    phone: string;
    street: string;
    city: string;
    state: string;
    postal_code: string;
    country: string;
    is_default: boolean;
  }
): Promise<Address> {
  const a = await apiRequest<{
    id: string;
    label: string;
    full_name: string;
    phone: string;
    street: string;
    city: string;
    state: string;
    postal_code: string;
    country: string;
    is_default: boolean;
  }>('/account/addresses', {
    method: 'POST',
    token,
    body: JSON.stringify(payload),
  });
  return {
    id: a.id,
    label: a.label,
    fullName: a.full_name,
    phone: a.phone,
    street: a.street,
    city: a.city,
    state: a.state,
    postalCode: a.postal_code,
    country: a.country,
    isDefault: a.is_default,
  };
}

export async function deleteAddressApi(token: string, id: string): Promise<void> {
  await apiRequest(`/account/addresses/${id}`, { method: 'DELETE', token });
}

export async function fetchWishlistApi(token: string): Promise<string[]> {
  return apiRequest<string[]>('/account/wishlist', { token });
}

export async function addWishlistApi(token: string, productId: string): Promise<string[]> {
  return apiRequest<string[]>(`/account/wishlist/${productId}`, {
    method: 'POST',
    token,
  });
}

export async function removeWishlistApi(token: string, productId: string): Promise<string[]> {
  return apiRequest<string[]>(`/account/wishlist/${productId}`, {
    method: 'DELETE',
    token,
  });
}

// ---------------- Admin Orders & Customers ----------------

export async function fetchAdminOrdersApi(
  token: string,
  params: { statusFilter?: string; search?: string } = {}
): Promise<Order[]> {
  const qs = new URLSearchParams();
  if (params.statusFilter && params.statusFilter !== 'All') {
    qs.set('status_filter', params.statusFilter);
  }
  if (params.search) qs.set('search', params.search);
  const res = await apiRequest<ApiOrder[]>(`/admin/orders?${qs.toString()}`, { token });
  return res.map(mapApiOrder);
}

export async function updateAdminOrderStatusApi(
  token: string,
  orderId: string,
  status: OrderStatus
): Promise<Order> {
  const res = await apiRequest<ApiOrder>(`/admin/orders/${orderId}/status`, {
    method: 'PATCH',
    token,
    body: JSON.stringify({ status }),
  });
  return mapApiOrder(res);
}

export async function fetchAdminCustomersApi(
  token: string,
  search?: string
): Promise<AdminCustomerRecord[]> {
  const qs = search ? `?search=${encodeURIComponent(search)}` : '';
  return apiRequest<AdminCustomerRecord[]>(`/admin/customers${qs}`, { token });
}

export async function fetchAdminCustomerDetailApi(
  token: string,
  customerId: string
): Promise<AdminCustomerDetail> {
  const res = await apiRequest<
    AdminCustomerRecord & { orders: ApiOrder[] }
  >(`/admin/customers/${customerId}`, { token });
  return {
    ...res,
    orders: res.orders.map(mapApiOrder),
  };
}

export async function toggleAdminCustomerStatusApi(
  token: string,
  customerId: string,
  isActive: boolean
): Promise<AdminCustomerRecord> {
  return apiRequest<AdminCustomerRecord>(`/admin/customers/${customerId}/status`, {
    method: 'PATCH',
    token,
    body: JSON.stringify({ is_active: isActive }),
  });
}
