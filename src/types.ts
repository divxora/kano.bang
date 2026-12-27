export type UserRole = 'CUSTOMER' | 'MERCHANT' | 'ADMIN';
export type MediaType = 'IMAGE' | 'VIDEO';
export type MediaStatus = 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';
export type OrderStatus = 'PENDING' | 'PAID' | 'FULFILLED' | 'CANCELLED';

export interface MediaVariantSet {
  thumbnail?: string;
  mobile?: string;
  tablet?: string;
  desktop?: string;
  webp?: string;
  avif?: string;
  hlsMaster?: string;
}

export interface MediaAsset {
  id: number;
  productId: number;
  type: MediaType;
  status: MediaStatus;
  originalUrl: string;
  hlsUrl: string | null;
  coverUrl: string | null;
  thumbnailUrl: string | null;
  variants: MediaVariantSet;
  altText: string;
  mimeType: string;
  fileSizeBytes: number | null;
  width: number | null;
  height: number | null;
  durationSeconds: string | null;
  sortOrder: number;
  isPrimary: boolean;
  createdAt: string;
}

export interface Product {
  id: number;
  slug: string;
  sku: string;
  title: string;
  subtitle: string;
  description: string;
  priceCents: number;
  currency: string;
  category: string;
  tags: string[];
  stock: number;
  isPublished: boolean;
  isFeatured: boolean;
  specs: Record<string, string>;
  merchantId: number | null;
  createdAt: string;
  updatedAt: string;
  mediaAssets: MediaAsset[];
}

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  photoUrl: string | null;
  role: UserRole;
}

export interface CartItem {
  id?: number;
  productId: number;
  quantity: number;
  product: Product;
}

export interface OrderItemSummary {
  id: number;
  productId: number | null;
  productTitle: string;
  productSku: string;
  unitPriceCents: number;
  quantity: number;
  imageUrl: string | null;
}

export interface OrderSummary {
  id: number;
  orderNumber: string;
  customerEmail: string;
  customerName: string;
  shippingAddress: string;
  shippingCity: string;
  shippingPostal: string;
  status: OrderStatus;
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  currency: string;
  createdAt: string;
  items: OrderItemSummary[];
}

export interface GeoCoords {
  latitude: number;
  longitude: number;
  accuracy: number;
}

export interface SavedAddress {
  street: string;
  city: string;
  state: string;
  postalCode: string;
  formattedAddress: string;
  country?: string;
  source: 'geolocation' | 'manual';
  latitude?: number | null;
  longitude?: number | null;
  updatedAt?: string;
}

export function formatPrice(cents: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}
