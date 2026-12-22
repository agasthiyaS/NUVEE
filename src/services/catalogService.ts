import { apiRequest } from '@/services/apiClient';
import { AudienceSegment, CategoryItem, Offer, Product } from '@/types';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000/api/v1';

interface ApiProductVariant {
  id: string;
  size: string;
  color_name: string;
  color_hex: string;
  stock: number;
}

interface ApiProductImageItem {
  id: string;
  url: string;
  view_type: string;
  sort_order: number;
}

interface ApiProductColor {
  id: string;
  name: string;
  hex: string;
  images: string[];
  image_items?: ApiProductImageItem[];
}

export interface ApiProduct {
  id: string;
  sku: string;
  name: string;
  subtitle: string;
  segment: AudienceSegment;
  category: string;
  collection: string;
  description: string;
  materials: string;
  price: number;
  discount_percent: number;
  discount_price?: number | null;
  images: string[];
  colors: ApiProductColor[];
  sizes: string[];
  variants: ApiProductVariant[];
  total_stock: number;
  is_available: boolean;
  is_new_arrival: boolean;
  is_trending: boolean;
  is_best_seller: boolean;
  created_at: string;
}

export interface AdminStats {
  total_products: number;
  published_products: number;
  draft_products: number;
  out_of_stock_products: number;
  new_arrivals: number;
  total_customers: number;
  total_orders: number;
  pending_orders: number;
  completed_orders: number;
  total_revenue: number;
}

export interface AdminProductListResponse {
  items: Product[];
  total: number;
  page: number;
  page_size: number;
}

export interface AdminProductPayload {
  name: string;
  subtitle?: string;
  sku: string;
  segment: AudienceSegment;
  category: string;
  collection?: string;
  description: string;
  materials?: string;
  price: number;
  discount_price?: number | null;
  is_available: boolean;
  is_new_arrival: boolean;
  is_trending: boolean;
}

export function mapApiProduct(p: ApiProduct): Product {
  return {
    id: p.id,
    sku: p.sku,
    name: p.name,
    subtitle: p.subtitle,
    segment: p.segment,
    category: p.category,
    collection: p.collection,
    description: p.description,
    materials: p.materials,
    price: p.price,
    discountPercent: p.discount_percent,
    images: p.images,
    colors: p.colors.map((c) => ({
      id: c.id,
      name: c.name,
      hex: c.hex,
      images: c.images,
      imageItems: (c.image_items ?? []).map((img) => ({
        id: img.id,
        url: img.url,
        viewType: img.view_type,
        sortOrder: img.sort_order,
      })),
    })),
    sizes: p.sizes,
    variants: p.variants.map((v) => ({
      id: v.id,
      size: v.size,
      colorName: v.color_name,
      colorHex: v.color_hex,
      stock: v.stock,
    })),
    isAvailable: p.is_available,
    isNewArrival: p.is_new_arrival,
    isTrending: p.is_trending,
    isBestSeller: p.is_best_seller,
    createdAt: p.created_at,
  };
}

export async function fetchPublicProducts(): Promise<Product[]> {
  const data = await apiRequest<ApiProduct[]>('/products');
  return data.map(mapApiProduct);
}

export async function fetchPublicCategories(): Promise<CategoryItem[]> {
  const data = await apiRequest<
    Array<{
      id: string;
      name: string;
      segment: AudienceSegment;
      description: string;
      image: string;
      is_active: boolean;
    }>
  >('/categories');
  return data.map((c) => ({
    id: c.id,
    name: c.name,
    segment: c.segment,
    description: c.description,
    image: c.image,
    isActive: c.is_active,
  }));
}

export async function fetchAdminStats(token: string): Promise<AdminStats> {
  return apiRequest<AdminStats>('/admin/stats', { token });
}

export async function fetchAdminProducts(
  token: string,
  params: {
    search?: string;
    segment?: string;
    statusFilter?: string;
    page?: number;
    pageSize?: number;
  } = {}
): Promise<AdminProductListResponse> {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.segment && params.segment !== 'All') qs.set('segment', params.segment);
  if (params.statusFilter && params.statusFilter !== 'all') {
    qs.set('status_filter', params.statusFilter);
  }
  if (params.page) qs.set('page', String(params.page));
  if (params.pageSize) qs.set('page_size', String(params.pageSize));

  const res = await apiRequest<{
    items: ApiProduct[];
    total: number;
    page: number;
    page_size: number;
  }>(`/admin/products?${qs.toString()}`, { token });

  return {
    items: res.items.map(mapApiProduct),
    total: res.total,
    page: res.page,
    page_size: res.page_size,
  };
}

export async function fetchAdminProduct(
  token: string,
  id: string
): Promise<Product> {
  const res = await apiRequest<ApiProduct>(`/admin/products/${id}`, { token });
  return mapApiProduct(res);
}

export async function createAdminProduct(
  token: string,
  payload: AdminProductPayload
): Promise<Product> {
  const res = await apiRequest<ApiProduct>('/admin/products', {
    method: 'POST',
    token,
    body: JSON.stringify(payload),
  });
  return mapApiProduct(res);
}

export async function updateAdminProduct(
  token: string,
  id: string,
  payload: Partial<AdminProductPayload>
): Promise<Product> {
  const res = await apiRequest<ApiProduct>(`/admin/products/${id}`, {
    method: 'PUT',
    token,
    body: JSON.stringify(payload),
  });
  return mapApiProduct(res);
}

export async function deleteAdminProduct(
  token: string,
  id: string
): Promise<{ deleted: boolean; archived: boolean; detail: string }> {
  return apiRequest<{ deleted: boolean; archived: boolean; detail: string }>(
    `/admin/products/${id}`,
    {
      method: 'DELETE',
      token,
    }
  );
}

// ---------------- Variants & Images ----------------

export async function addProductColorApi(
  token: string,
  productId: string,
  payload: { name: string; hex: string; sizes: string[]; default_stock: number }
): Promise<Product> {
  const res = await apiRequest<ApiProduct>(`/admin/products/${productId}/colors`, {
    method: 'POST',
    token,
    body: JSON.stringify(payload),
  });
  return mapApiProduct(res);
}

export async function updateProductColorApi(
  token: string,
  colorId: string,
  payload: { name?: string; hex?: string }
): Promise<Product> {
  const res = await apiRequest<ApiProduct>(`/admin/colors/${colorId}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(payload),
  });
  return mapApiProduct(res);
}

export async function deleteProductColorApi(
  token: string,
  colorId: string
): Promise<Product> {
  const res = await apiRequest<ApiProduct>(`/admin/colors/${colorId}`, {
    method: 'DELETE',
    token,
  });
  return mapApiProduct(res);
}

export async function addSizeToColorApi(
  token: string,
  colorId: string,
  payload: { size: string; stock: number }
): Promise<Product> {
  const res = await apiRequest<ApiProduct>(`/admin/colors/${colorId}/sizes`, {
    method: 'POST',
    token,
    body: JSON.stringify(payload),
  });
  return mapApiProduct(res);
}

export async function updateVariantStockApi(
  token: string,
  variantId: string,
  stock: number
): Promise<Product> {
  const res = await apiRequest<ApiProduct>(`/admin/variants/${variantId}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify({ stock }),
  });
  return mapApiProduct(res);
}

export async function deleteVariantApi(
  token: string,
  variantId: string
): Promise<Product> {
  const res = await apiRequest<ApiProduct>(`/admin/variants/${variantId}`, {
    method: 'DELETE',
    token,
  });
  return mapApiProduct(res);
}

export async function uploadColorImagesApi(
  token: string,
  colorId: string,
  files: File[],
  viewType = 'side'
): Promise<Product> {
  const formData = new FormData();
  formData.append('view_type', viewType);
  files.forEach((f) => formData.append('files', f));

  const response = await fetch(`${API_BASE_URL}/admin/colors/${colorId}/images`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });

  if (!response.ok) {
    let message = `Image upload failed (${response.status})`;
    try {
      const err = await response.json();
      if (typeof err?.detail === 'string') message = err.detail;
    } catch {
      // ignore
    }
    throw new Error(message);
  }
  const data = (await response.json()) as ApiProduct;
  return mapApiProduct(data);
}

export async function reorderColorImagesApi(
  token: string,
  colorId: string,
  imageIds: string[]
): Promise<Product> {
  const res = await apiRequest<ApiProduct>(`/admin/colors/${colorId}/images/reorder`, {
    method: 'PATCH',
    token,
    body: JSON.stringify({ image_ids: imageIds }),
  });
  return mapApiProduct(res);
}

export async function deleteColorImageApi(
  token: string,
  imageId: string
): Promise<Product> {
  const res = await apiRequest<ApiProduct>(`/admin/images/${imageId}`, {
    method: 'DELETE',
    token,
  });
  return mapApiProduct(res);
}

// ---------------- Categories & Offers ----------------

export async function fetchAdminCategoriesApi(token: string): Promise<CategoryItem[]> {
  const data = await apiRequest<
    Array<{
      id: string;
      name: string;
      segment: AudienceSegment;
      description: string;
      image: string;
      is_active: boolean;
    }>
  >('/admin/categories', { token });
  return data.map((c) => ({
    id: c.id,
    name: c.name,
    segment: c.segment,
    description: c.description,
    image: c.image,
    isActive: c.is_active,
  }));
}

export async function createAdminCategoryApi(
  token: string,
  payload: { name: string; segment: AudienceSegment; description: string }
): Promise<CategoryItem> {
  const c = await apiRequest<{
    id: string;
    name: string;
    segment: AudienceSegment;
    description: string;
    image: string;
    is_active: boolean;
  }>('/admin/categories', {
    method: 'POST',
    token,
    body: JSON.stringify(payload),
  });
  return {
    id: c.id,
    name: c.name,
    segment: c.segment,
    description: c.description,
    image: c.image,
    isActive: c.is_active,
  };
}

export async function updateAdminCategoryApi(
  token: string,
  id: string,
  payload: { is_active?: boolean }
): Promise<CategoryItem> {
  const c = await apiRequest<{
    id: string;
    name: string;
    segment: AudienceSegment;
    description: string;
    image: string;
    is_active: boolean;
  }>(`/admin/categories/${id}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(payload),
  });
  return {
    id: c.id,
    name: c.name,
    segment: c.segment,
    description: c.description,
    image: c.image,
    isActive: c.is_active,
  };
}

export async function deleteAdminCategoryApi(token: string, id: string): Promise<void> {
  await apiRequest(`/admin/categories/${id}`, { method: 'DELETE', token });
}

export async function fetchAdminOffersApi(token: string): Promise<Offer[]> {
  const rows = await apiRequest<
    Array<{
      id: string;
      code: string;
      title: string;
      description: string;
      discount_percent: number;
      min_order_amount: number;
      is_active: boolean;
      expires_at: string;
    }>
  >('/admin/offers', { token });
  return rows.map((o) => ({
    id: o.id,
    code: o.code,
    title: o.title,
    description: o.description,
    discountPercent: o.discount_percent,
    minOrderAmount: o.min_order_amount,
    isActive: o.is_active,
    expiresAt: o.expires_at,
  }));
}

export async function createAdminOfferApi(
  token: string,
  payload: {
    code: string;
    title: string;
    description: string;
    discount_percent: number;
    min_order_amount: number;
    expires_at: string;
  }
): Promise<Offer> {
  const o = await apiRequest<{
    id: string;
    code: string;
    title: string;
    description: string;
    discount_percent: number;
    min_order_amount: number;
    is_active: boolean;
    expires_at: string;
  }>('/admin/offers', {
    method: 'POST',
    token,
    body: JSON.stringify(payload),
  });
  return {
    id: o.id,
    code: o.code,
    title: o.title,
    description: o.description,
    discountPercent: o.discount_percent,
    minOrderAmount: o.min_order_amount,
    isActive: o.is_active,
    expiresAt: o.expires_at,
  };
}

export async function toggleAdminOfferApi(token: string, id: string): Promise<Offer> {
  const o = await apiRequest<{
    id: string;
    code: string;
    title: string;
    description: string;
    discount_percent: number;
    min_order_amount: number;
    is_active: boolean;
    expires_at: string;
  }>(`/admin/offers/${id}/toggle`, { method: 'PATCH', token });
  return {
    id: o.id,
    code: o.code,
    title: o.title,
    description: o.description,
    discountPercent: o.discount_percent,
    minOrderAmount: o.min_order_amount,
    isActive: o.is_active,
    expiresAt: o.expires_at,
  };
}

export async function deleteAdminOfferApi(token: string, id: string): Promise<void> {
  await apiRequest(`/admin/offers/${id}`, { method: 'DELETE', token });
}
