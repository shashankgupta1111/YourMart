import { z } from 'zod';

export const MOBILE_ACCOUNT_TYPES = ['CUSTOMER', 'VENDOR', 'DELIVERY_PARTNER'] as const;

export const accountTypeSchema = z.enum(MOBILE_ACCOUNT_TYPES);

export const sendOtpSchema = z.object({
  phone: z
    .string()
    .regex(/^[6-9]\d{9}$/, 'Please enter a valid 10-digit Indian mobile number'),
  accountType: accountTypeSchema.default('CUSTOMER'),
});

export const verifyOtpSchema = z.object({
  phone: z
    .string()
    .regex(/^[6-9]\d{9}$/, 'Please enter a valid 10-digit Indian mobile number'),
  otp: z
    .string()
    .length(6, 'OTP must be exactly 6 digits')
    .regex(/^\d+$/, 'OTP must contain numbers only'),
  accountType: accountTypeSchema.default('CUSTOMER'),
  deviceToken: z.string().min(1).optional(),
  platform: z.enum(['ios', 'android', 'web']).optional(),
});

export const addressSchema = z.object({
  label: z.enum(['Home', 'Work', 'Other']).default('Home'),
  street: z.string().min(3, 'Street address is too short').max(255),
  landmark: z.string().max(255).optional(),
  city: z.string().min(2).max(100),
  state: z.string().min(2).max(100),
  postalCode: z.string().regex(/^\d{6}$/, 'Must be a 6-digit postal PIN code'),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  isDefault: z.boolean().default(false),
});

export const addItemToCartSchema = z.object({
  shopProductId: z.string().uuid('Invalid shop product ID'),
  quantity: z.number().int().min(1, 'Quantity must be at least 1').max(99),
});

export const updateCartItemSchema = z.object({
  quantity: z.number().int().min(0, 'Quantity cannot be negative').max(99),
});

export const createShopSchema = z.object({
  name: z.string().min(3).max(255),
  categoryId: z.string().uuid(),
  description: z.string().max(1000).optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  deliveryRadiusKm: z.number().min(0.5).max(30).default(5.0),
  minOrderAmount: z.number().min(0).default(0),
});

export type SendOtpInput = z.infer<typeof sendOtpSchema>;
export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;
export type AddressInput = z.infer<typeof addressSchema>;
export type AddItemToCartInput = z.infer<typeof addItemToCartSchema>;
export type UpdateCartItemInput = z.infer<typeof updateCartItemSchema>;
export type CreateShopInput = z.infer<typeof createShopSchema>;
