export type AudienceSegment = 'Men' | 'Women' | 'Kids';

export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Processing'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled';

export type PaymentStatus = 'Paid' | 'Pending' | 'Refunded';

export type UserRole = 'customer' | 'admin';

export interface ProductImageItem {
  id: string;
  url: string;
  viewType: string;
  sortOrder: number;
}

export interface ProductColor {
  id?: string;
  name: string;
  hex: string;
  images?: string[];
  imageItems?: ProductImageItem[];
}

export interface ProductVariant {
  id: string;
  size: string;
  colorName: string;
  colorHex: string;
  stock: number;
}

export interface Product {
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
  discountPercent?: number;
  images: string[];
  colors: ProductColor[];
  sizes: string[];
  variants: ProductVariant[];
  isAvailable: boolean;
  isNewArrival?: boolean;
  isTrending?: boolean;
  isBestSeller?: boolean;
  createdAt: string;
}

export interface CategoryItem {
  id: string;
  name: string;
  segment: AudienceSegment;
  description: string;
  image: string;
  isActive: boolean;
}

export interface CartItem {
  id: string;
  productId: string;
  name: string;
  image: string;
  size: string;
  colorName: string;
  colorHex: string;
  unitPrice: number;
  quantity: number;
}

export interface Address {
  id: string;
  label: string;
  fullName: string;
  phone: string;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault?: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone?: string;
  isActive?: boolean;
  joinedAt: string;
  addresses?: Address[];
}

export interface OrderItem {
  productId: string;
  productName: string;
  image: string;
  size: string;
  colorName: string;
  quantity: number;
  unitPrice: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  items: OrderItem[];
  subtotal: number;
  discountAmount: number;
  shippingFee: number;
  total: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: string;
  shippingAddress: Omit<Address, 'id' | 'label' | 'isDefault'>;
  createdAt: string;
  updatedAt: string;
  trackingCode?: string;
}

export interface Offer {
  id: string;
  code: string;
  title: string;
  description: string;
  discountPercent: number;
  minOrderAmount: number;
  isActive: boolean;
  expiresAt: string;
}
