export const APP_NAME = 'YourMart';
export const APP_TAGLINE = 'Your Neighbourhood. Your Shops. YourMart.';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export const OTP_EXPIRY_SECONDS = 300; // 5 minutes
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;

export const STOCK_RESERVATION_TTL_MINUTES = 15;
export const ORDER_AUTO_CANCEL_TIMEOUT_MINUTES = 10;

export const DEFAULT_DELIVERY_RADIUS_KM = 5.0;
export const MAX_DELIVERY_RADIUS_KM = 20.0;

export const CURRENCY_CODE = 'INR';
export const CURRENCY_SYMBOL = '₹';

export const FILE_UPLOAD_LIMITS = {
  KYC_DOCUMENT_MAX_BYTES: 10 * 1024 * 1024, // 10MB
  PRODUCT_IMAGE_MAX_BYTES: 5 * 1024 * 1024, // 5MB
  ALLOWED_IMAGE_MIME_TYPES: ['image/jpeg', 'image/png', 'image/webp'],
  ALLOWED_DOCUMENT_MIME_TYPES: ['application/pdf', 'image/jpeg', 'image/png'],
};

export const API_VERSION = 'v1';
export const API_GLOBAL_PREFIX = 'api/v1';
