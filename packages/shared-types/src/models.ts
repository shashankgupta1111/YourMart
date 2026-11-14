import {
  UserRole,
  AdminSubRole,
  OrderStatus,
  DeliveryMode,
  PaymentMethod,
  PaymentStatus,
  VerificationStatus,
  SubscriptionPlanTier,
  SubscriptionStatus,
} from './enums';

export interface UserProfile {
  id: string;
  phone: string;
  email?: string;
  name?: string;
  role: UserRole;
  subRoles?: AdminSubRole[];
  isActive: boolean;
  createdAt: string;
}

export interface Address {
  id: string;
  userId: string;
  label?: string; // 'Home', 'Work', 'Other'
  street: string;
  landmark?: string;
  city: string;
  state: string;
  postalCode: string;
  latitude: number;
  longitude: number;
  isDefault: boolean;
}

export interface ShopSummary {
  id: string;
  vendorId: string;
  categoryId: string;
  name: string;
  slug: string;
  description?: string;
  logoUrl?: string;
  coverImageUrl?: string;
  latitude: number;
  longitude: number;
  distanceKm?: number;
  deliveryRadiusKm: number;
  minOrderAmount: number;
  isOpen: boolean;
  isVerified: boolean;
  rating?: number;
}

export interface ProductSummary {
  id: string;
  shopProductId: string;
  shopId: string;
  name: string;
  description?: string;
  imageUrl?: string;
  price: number;
  originalPrice?: number;
  inStock: boolean;
  availableQuantity: number;
  unit?: string;
  sku?: string;
}

export interface CartItem {
  id: string;
  shopProductId: string;
  productName: string;
  price: number;
  quantity: number;
  imageUrl?: string;
}

export interface CartSummary {
  shopId: string;
  shopName: string;
  items: CartItem[];
  subtotal: number;
  estimatedDeliveryFee: number;
  estimatedTotal: number;
}

export interface OrderItemSnapshot {
  id: string;
  shopProductId: string;
  productName: string;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
}

export interface OrderSummary {
  id: string;
  orderNumber: string;
  userId: string;
  shopId: string;
  shopName: string;
  status: OrderStatus;
  deliveryMode: DeliveryMode;
  items: OrderItemSnapshot[];
  subtotal: number;
  deliveryFee: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  createdAt: string;
}

export interface SubscriptionPlan {
  id: string;
  tier: SubscriptionPlanTier;
  name: string;
  description: string;
  monthlyPrice: number;
  annualPrice: number;
  maxShops: number;
  maxProductsPerShop: number;
  features: string[];
}
