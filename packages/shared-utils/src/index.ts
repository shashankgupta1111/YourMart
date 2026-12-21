/**
 * Convert rupees to integer paise (e.g. 450.50 -> 45050)
 */
export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

/**
 * Convert integer paise to decimal rupees (e.g. 45050 -> 450.50)
 */
export function paiseToRupees(paise: number): number {
  return Math.round(paise) / 100;
}

/**
 * Format numerical rupee value with ₹ symbol
 */
export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amount);
}

/**
 * Calculate Great-Circle distance between two coordinates using Haversine formula
 */
export function calculateHaversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371; // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

/**
 * Normalize an Indian phone number to 10 digits
 */
export function normalizePhoneNumber(rawPhone: string): string {
  const cleaned = rawPhone.replace(/\D/g, '');
  if (cleaned.length === 10) return cleaned;
  if (cleaned.length === 12 && cleaned.startsWith('91')) return cleaned.slice(2);
  if (cleaned.length === 11 && cleaned.startsWith('0')) return cleaned.slice(1);
  return cleaned;
}

const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;

/**
 * Sanitize user-entered phone input to at most 10 digits, stripping non-digits
 * and optional +91 / 0 prefixes when pasted.
 */
export function sanitizeIndianPhoneInput(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length >= 12 && digits.startsWith('91')) {
    return digits.slice(2, 12);
  }
  if (digits.length >= 11 && digits.startsWith('0')) {
    return digits.slice(1, 11);
  }
  return digits.slice(0, 10);
}

export interface PhoneValidationResult {
  normalized: string;
  isValid: boolean;
  error: string | null;
}

/**
 * Validate an Indian 10-digit mobile number.
 * In `live` mode, suppresses "empty" / "too short" errors while the user is still typing,
 * but immediately flags an invalid starting digit (0-5).
 */
export function validateIndianPhoneInput(
  rawPhone: string,
  options?: { live?: boolean },
): PhoneValidationResult {
  const normalized = sanitizeIndianPhoneInput(rawPhone);
  const live = options?.live === true;

  if (normalized.length === 0) {
    return {
      normalized,
      isValid: false,
      error: live ? null : 'Please enter your 10-digit mobile number.',
    };
  }

  if (!/^[6-9]/.test(normalized)) {
    return {
      normalized,
      isValid: false,
      error: 'Indian mobile numbers must start with 6, 7, 8, or 9.',
    };
  }

  if (normalized.length < 10) {
    return {
      normalized,
      isValid: false,
      error: live ? null : `Mobile number must be 10 digits (${normalized.length}/10 entered).`,
    };
  }

  if (!INDIAN_MOBILE_REGEX.test(normalized)) {
    return {
      normalized,
      isValid: false,
      error: 'Please enter a valid 10-digit Indian mobile number.',
    };
  }

  return {
    normalized,
    isValid: true,
    error: null,
  };
}

/**
 * Generate human-readable, collision-resistant order number (YM-YYYYMMDD-XXXXXX)
 */
export function generateOrderNumber(): string {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const timePart = (Date.now() % 1679616).toString(36).toUpperCase().padStart(4, '0').slice(-4);
  const randPart = Math.floor(Math.random() * 1296)
    .toString(36)
    .toUpperCase()
    .padStart(2, '0');
  return `YM-${date}-${timePart}${randPart}`;
}
