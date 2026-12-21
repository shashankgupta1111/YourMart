import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';

export const FEATURE_FLAG_KEYS = {
  GOOGLE_LOGIN_ENABLED: 'google_login_enabled',
  RATINGS_REVIEWS_ENABLED: 'ratings_reviews_enabled',
  SHOP_DISCOVERY_RADIUS_KM: 'shop_discovery_radius_km',
  COD_ENABLED: 'cod_enabled',
  ONLINE_PAYMENTS_ENABLED: 'online_payments_enabled',
  COUPONS_ENABLED: 'coupons_enabled',
  ORDER_CANCELLATION_ENABLED: 'order_cancellation_enabled',
  MAINTENANCE_MODE: 'maintenance_mode',
  VENDOR_SELF_REGISTRATION_ENABLED: 'vendor_self_registration_enabled',
  DELIVERY_PARTNER_REGISTRATION_ENABLED: 'delivery_partner_registration_enabled',
  LIVE_TRACKING_ENABLED: 'live_tracking_enabled',
  ONE_TAP_REORDER_ENABLED: 'one_tap_reorder_enabled',
  PRODUCT_VARIANTS_ENABLED: 'product_variants_enabled',
  AUTO_DISPATCH_ENABLED: 'auto_dispatch_enabled',
  COD_FLOATING_CASH_LIMIT_ENABLED: 'cod_floating_cash_limit_enabled',
} as const;

export const DEFAULT_SHOP_DISCOVERY_RADIUS_KM = 10;
export const MIN_SHOP_DISCOVERY_RADIUS_KM = 0.5;
export const MAX_SHOP_DISCOVERY_RADIUS_KM = 20000;

export interface FeatureFlagItem {
  id: string;
  key: string;
  name: string;
  description: string | null;
  enabled: boolean;
  value: string | null;
  updatedById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ShopDiscoveryRadiusConfig {
  enabled: boolean;
  radiusKm: number;
}

export interface PublicAuthConfig {
  googleLoginEnabled: boolean;
  googleClientId: string | null;
  devGoogleAuthAvailable: boolean;
  ratingsReviewsEnabled: boolean;
  shopDiscoveryRadiusKm: number;
  codEnabled: boolean;
  onlinePaymentsEnabled: boolean;
  couponsEnabled: boolean;
  orderCancellationEnabled: boolean;
  maintenanceMode: boolean;
  vendorSelfRegistrationEnabled: boolean;
  deliveryPartnerRegistrationEnabled: boolean;
  liveTrackingEnabled: boolean;
  oneTapReorderEnabled: boolean;
  productVariantsEnabled: boolean;
  autoDispatchEnabled: boolean;
  codFloatingCashLimitEnabled: boolean;
}

const DEFAULT_FLAGS: Array<{
  key: string;
  name: string;
  description: string;
  enabled: boolean;
  value?: string;
}> = [
  {
    key: FEATURE_FLAG_KEYS.GOOGLE_LOGIN_ENABLED,
    name: 'Google Login',
    description:
      'Allow users (Admin, Customer, Vendor, Delivery Partner) to sign in with Google OAuth.',
    enabled: false,
  },
  {
    key: FEATURE_FLAG_KEYS.RATINGS_REVIEWS_ENABLED,
    name: 'Ratings & Reviews',
    description:
      'Allow customers to rate shops, items, and delivery partners, and show reviews across Customer, Vendor, and Delivery apps.',
    enabled: true,
  },
  {
    key: FEATURE_FLAG_KEYS.SHOP_DISCOVERY_RADIUS_KM,
    name: 'Shop Visibility Radius (km)',
    description:
      'Maximum distance (0.5–20,000 km) from the customer within which shops are visible. When enabled, overrides individual shop delivery radius for discovery; when disabled, falls back to 10 km and each shop delivery radius.',
    enabled: true,
    value: String(DEFAULT_SHOP_DISCOVERY_RADIUS_KM),
  },
  {
    key: FEATURE_FLAG_KEYS.COD_ENABLED,
    name: 'Cash on Delivery (COD)',
    description:
      'Allow customers to place orders using Cash on Delivery at checkout.',
    enabled: true,
  },
  {
    key: FEATURE_FLAG_KEYS.ONLINE_PAYMENTS_ENABLED,
    name: 'Online Payments (Razorpay / UPI)',
    description:
      'Allow customers to pay online via UPI, cards, and wallets powered by Razorpay.',
    enabled: true,
  },
  {
    key: FEATURE_FLAG_KEYS.COUPONS_ENABLED,
    name: 'Promotional Coupons',
    description:
      'Allow customers to apply promotional coupon codes and receive discounts at checkout.',
    enabled: true,
  },
  {
    key: FEATURE_FLAG_KEYS.ORDER_CANCELLATION_ENABLED,
    name: 'Customer Order Cancellation',
    description:
      'Allow customers to cancel PENDING or ACCEPTED orders directly from the Order Tracking screen.',
    enabled: true,
  },
  {
    key: FEATURE_FLAG_KEYS.MAINTENANCE_MODE,
    name: 'Maintenance Mode (Pause Orders)',
    description:
      'Temporarily pause all new customer order placements across the marketplace during maintenance.',
    enabled: false,
  },
  {
    key: FEATURE_FLAG_KEYS.VENDOR_SELF_REGISTRATION_ENABLED,
    name: 'Vendor Self-Registration',
    description:
      'Allow new shop owners to submit vendor onboarding & KYC applications from the Vendor app.',
    enabled: true,
  },
  {
    key: FEATURE_FLAG_KEYS.DELIVERY_PARTNER_REGISTRATION_ENABLED,
    name: 'Delivery Partner Registration',
    description:
      'Allow new delivery drivers to register and submit KYC documents from the Delivery app.',
    enabled: true,
  },
  {
    key: FEATURE_FLAG_KEYS.LIVE_TRACKING_ENABLED,
    name: 'Live Map Tracking & Auto-GPS',
    description:
      'Show interactive live map tracking with dynamic ETA on customer order tracking and stream continuous GPS telemetry from delivery partners.',
    enabled: true,
  },
  {
    key: FEATURE_FLAG_KEYS.ONE_TAP_REORDER_ENABLED,
    name: 'One-Tap Order Reorder',
    description:
      'Allow customers to repopulate their cart from past orders with a single tap on the Orders History screen.',
    enabled: true,
  },
  {
    key: FEATURE_FLAG_KEYS.PRODUCT_VARIANTS_ENABLED,
    name: 'Product Variants Selection',
    description:
      'Allow customers to choose size/weight/pack variants on product pages and persist variant selections in cart and orders.',
    enabled: true,
  },
  {
    key: FEATURE_FLAG_KEYS.AUTO_DISPATCH_ENABLED,
    name: 'Fleet Auto-Dispatch & Offer Timer',
    description:
      'Automatically assign ready orders to the nearest online rider with a 30-second countdown timer and timeout cascade.',
    enabled: true,
  },
  {
    key: FEATURE_FLAG_KEYS.COD_FLOATING_CASH_LIMIT_ENABLED,
    name: 'COD Floating Cash Limit Guard',
    description:
      'Track cash-in-hand per delivery partner and pause COD job auto-dispatch when a rider reaches their floating cash limit.',
    enabled: true,
  },
];

const FLAG_CACHE_TTL_MS = 60_000;

@Injectable()
export class FeatureFlagsService {
  private readonly logger = new Logger(FeatureFlagsService.name);
  private defaultsEnsured = false;
  private allFlagsLoadedUntil = 0;
  private flagCache = new Map<
    string,
    { enabled: boolean; value: string | null; expiresAt: number }
  >();

  constructor(private readonly prisma: PrismaService) {}

  private async ensureDefaultFlags(): Promise<void> {
    if (this.defaultsEnsured) {
      return;
    }
    const existingRows = this.prisma.featureFlag.findMany
      ? await this.prisma.featureFlag.findMany({
          select: { key: true, name: true, description: true },
        })
      : [];
    const existingMap = new Map(existingRows.map((row) => [row.key, row]));

    const toUpsert = DEFAULT_FLAGS.filter((def) => {
      const existing = existingMap.get(def.key);
      return !existing || existing.name !== def.name || existing.description !== def.description;
    });

    if (toUpsert.length > 0) {
      await Promise.all(
        toUpsert.map((def) =>
          this.prisma.featureFlag.upsert({
            where: { key: def.key },
            update: {
              name: def.name,
              description: def.description,
            },
            create: {
              key: def.key,
              name: def.name,
              description: def.description,
              enabled: def.enabled,
              value: def.value ?? null,
            },
          }),
        ),
      );
    }
    this.defaultsEnsured = true;
  }

  private async preloadAllFlags(): Promise<void> {
    const now = Date.now();
    if (this.allFlagsLoadedUntil > now) {
      return;
    }
    if (!this.prisma.featureFlag.findMany) {
      return;
    }
    const rows = await this.prisma.featureFlag.findMany({
      select: { key: true, enabled: true, value: true },
    });
    const expiresAt = now + FLAG_CACHE_TTL_MS;
    const rowMap = new Map(rows.map((row) => [row.key, row]));
    for (const def of DEFAULT_FLAGS) {
      const row = rowMap.get(def.key);
      this.flagCache.set(def.key, {
        enabled: row ? row.enabled : def.enabled,
        value: row ? (row.value ?? def.value ?? null) : (def.value ?? null),
        expiresAt,
      });
    }
    this.allFlagsLoadedUntil = expiresAt;
  }

  async listFlags(): Promise<FeatureFlagItem[]> {
    await this.ensureDefaultFlags();
    return await this.prisma.featureFlag.findMany({
      orderBy: { name: 'asc' },
    });
  }

  private async getCachedFlag(key: string): Promise<{ enabled: boolean; value: string | null }> {
    const cached = this.flagCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return { enabled: cached.enabled, value: cached.value };
    }
    const flag = await this.prisma.featureFlag.findUnique({
      where: { key },
      select: { enabled: true, value: true },
    });
    const defaultDef = DEFAULT_FLAGS.find((item) => item.key === key);
    const enabled = flag ? flag.enabled : (defaultDef?.enabled ?? false);
    const value = flag ? (flag.value ?? defaultDef?.value ?? null) : (defaultDef?.value ?? null);
    this.flagCache.set(key, {
      enabled,
      value,
      expiresAt: Date.now() + FLAG_CACHE_TTL_MS,
    });
    return { enabled, value };
  }

  async isEnabled(key: string): Promise<boolean> {
    const flag = await this.getCachedFlag(key);
    return flag.enabled;
  }

  /**
   * Throw ForbiddenException if the specified feature flag is disabled.
   */
  async assertEnabled(key: string, message: string): Promise<void> {
    const enabled = await this.isEnabled(key);
    if (!enabled) {
      throw new ForbiddenException(message);
    }
  }

  /**
   * Throw ServiceUnavailableException (or ForbiddenException) if the flag is enabled (e.g. maintenance_mode).
   */
  async assertNotEnabled(
    key: string,
    message: string,
    options?: { serviceUnavailable?: boolean },
  ): Promise<void> {
    const enabled = await this.isEnabled(key);
    if (enabled) {
      if (options?.serviceUnavailable) {
        throw new ServiceUnavailableException(message);
      }
      throw new ForbiddenException(message);
    }
  }

  async getShopDiscoveryRadiusConfig(): Promise<ShopDiscoveryRadiusConfig> {
    const flag = await this.getCachedFlag(FEATURE_FLAG_KEYS.SHOP_DISCOVERY_RADIUS_KM);
    const parsed = flag.value !== null ? Number(flag.value) : NaN;
    const radiusKm =
      Number.isFinite(parsed) &&
      parsed >= MIN_SHOP_DISCOVERY_RADIUS_KM &&
      parsed <= MAX_SHOP_DISCOVERY_RADIUS_KM
        ? parsed
        : DEFAULT_SHOP_DISCOVERY_RADIUS_KM;

    return {
      enabled: flag.enabled,
      radiusKm: flag.enabled ? radiusKm : DEFAULT_SHOP_DISCOVERY_RADIUS_KM,
    };
  }

  async updateFlag(
    adminId: string,
    key: string,
    enabled: boolean,
    value?: string,
  ): Promise<FeatureFlagItem> {
    await this.ensureDefaultFlags();

    const existing = await this.prisma.featureFlag.findUnique({
      where: { key },
    });
    if (!existing) {
      throw new NotFoundException(`Feature flag '${key}' not found`);
    }

    let nextValue = existing.value;
    if (value !== undefined) {
      const trimmed = value.trim();
      if (key === FEATURE_FLAG_KEYS.SHOP_DISCOVERY_RADIUS_KM) {
        const parsed = Number(trimmed);
        if (
          !trimmed ||
          !Number.isFinite(parsed) ||
          parsed < MIN_SHOP_DISCOVERY_RADIUS_KM ||
          parsed > MAX_SHOP_DISCOVERY_RADIUS_KM
        ) {
          throw new BadRequestException(
            `Shop visibility radius must be a number between ${MIN_SHOP_DISCOVERY_RADIUS_KM} and ${MAX_SHOP_DISCOVERY_RADIUS_KM} km`,
          );
        }
        nextValue = String(Math.round(parsed * 10) / 10);
      } else {
        nextValue = trimmed.length > 0 ? trimmed : null;
      }
    }

    const updated = await this.prisma.featureFlag.update({
      where: { key },
      data: {
        enabled,
        value: nextValue,
        updatedById: adminId,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId: adminId,
        action: 'FEATURE_FLAG_UPDATED',
        entityType: 'FEATURE_FLAG',
        entityId: updated.id,
        metadata: {
          key: updated.key,
          previousValue: existing.enabled,
          newValue: updated.enabled,
          ...(value !== undefined
            ? { previousConfigValue: existing.value, newConfigValue: updated.value }
            : {}),
        },
      },
    });

    this.flagCache.set(updated.key, {
      enabled: updated.enabled,
      value: updated.value,
      expiresAt: Date.now() + FLAG_CACHE_TTL_MS,
    });

    this.logger.log(
      `[FEATURE FLAG] ${updated.key} set to enabled=${updated.enabled}${
        updated.value !== null ? ` value=${updated.value}` : ''
      } by admin ${adminId}`,
    );

    return updated;
  }

  async getPublicAuthConfig(): Promise<PublicAuthConfig> {
    await this.preloadAllFlags();
    const [
      googleLoginEnabled,
      ratingsReviewsEnabled,
      discoveryConfig,
      codEnabled,
      onlinePaymentsEnabled,
      couponsEnabled,
      orderCancellationEnabled,
      maintenanceMode,
      vendorSelfRegistrationEnabled,
      deliveryPartnerRegistrationEnabled,
      liveTrackingEnabled,
      oneTapReorderEnabled,
      productVariantsEnabled,
      autoDispatchEnabled,
      codFloatingCashLimitEnabled,
    ] = await Promise.all([
      this.isEnabled(FEATURE_FLAG_KEYS.GOOGLE_LOGIN_ENABLED),
      this.isEnabled(FEATURE_FLAG_KEYS.RATINGS_REVIEWS_ENABLED),
      this.getShopDiscoveryRadiusConfig(),
      this.isEnabled(FEATURE_FLAG_KEYS.COD_ENABLED),
      this.isEnabled(FEATURE_FLAG_KEYS.ONLINE_PAYMENTS_ENABLED),
      this.isEnabled(FEATURE_FLAG_KEYS.COUPONS_ENABLED),
      this.isEnabled(FEATURE_FLAG_KEYS.ORDER_CANCELLATION_ENABLED),
      this.isEnabled(FEATURE_FLAG_KEYS.MAINTENANCE_MODE),
      this.isEnabled(FEATURE_FLAG_KEYS.VENDOR_SELF_REGISTRATION_ENABLED),
      this.isEnabled(FEATURE_FLAG_KEYS.DELIVERY_PARTNER_REGISTRATION_ENABLED),
      this.isEnabled(FEATURE_FLAG_KEYS.LIVE_TRACKING_ENABLED),
      this.isEnabled(FEATURE_FLAG_KEYS.ONE_TAP_REORDER_ENABLED),
      this.isEnabled(FEATURE_FLAG_KEYS.PRODUCT_VARIANTS_ENABLED),
      this.isEnabled(FEATURE_FLAG_KEYS.AUTO_DISPATCH_ENABLED),
      this.isEnabled(FEATURE_FLAG_KEYS.COD_FLOATING_CASH_LIMIT_ENABLED),
    ]);
    const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim() || null;
    const isProd = process.env.NODE_ENV === 'production';

    return {
      googleLoginEnabled,
      googleClientId,
      devGoogleAuthAvailable: !isProd && !googleClientId,
      ratingsReviewsEnabled,
      shopDiscoveryRadiusKm: discoveryConfig.radiusKm,
      codEnabled,
      onlinePaymentsEnabled,
      couponsEnabled,
      orderCancellationEnabled,
      maintenanceMode,
      vendorSelfRegistrationEnabled,
      deliveryPartnerRegistrationEnabled,
      liveTrackingEnabled,
      oneTapReorderEnabled,
      productVariantsEnabled,
      autoDispatchEnabled,
      codFloatingCashLimitEnabled,
    };
  }
}
