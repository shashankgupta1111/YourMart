---
name: feature-flags
description: Super Admin feature toggles, parameterized platform flags (e.g. shop visibility radius), audit logging, /auth/config exposure, and end-to-end backend/mobile enforcement for YourMart. Use when adding, modifying, or wiring platform feature flags in NestJS, Next.js Admin, or React Native.
---

# Feature Flags & Super Admin Toggles for YourMart

YourMart manages platform-wide operational controls via the `feature_flags` PostgreSQL table (`FeatureFlag` Prisma model), surfaced in Super Admin (`/settings`) and cached for 60s in `FeatureFlagsService`.

## 1. Active Platform Feature Flags

| Category | Key | Type | Default | Enforced In |
| :--- | :--- | :--- | :--- | :--- |
| **Operations** | `maintenance_mode` | Boolean | `false` | `OrdersService.createOrder` (`503`) + `CheckoutScreen` |
| **Operations** | `order_cancellation_enabled` | Boolean | `true` | `OrdersService.updateStatus` (`403`) + `OrderTrackingScreen` |
| **Operations** | `live_tracking_enabled` | Boolean | `true` | `OrderTrackingScreen` (`LiveTrackingMap`) + `ActiveTripScreen` auto-GPS |
| **Operations** | `auto_dispatch_enabled` | Boolean | `true` | `DeliveryDispatchService.dispatchNextPartner` + `JobsFeedScreen` offer banner |
| **Payments & Checkout** | `cod_enabled` | Boolean | `true` | `OrdersService.createOrder` + `CheckoutScreen` |
| **Payments & Checkout** | `online_payments_enabled` | Boolean | `true` | `OrdersService.createOrder` + `CheckoutScreen` |
| **Payments & Checkout** | `coupons_enabled` | Boolean | `true` | `CheckoutService.calculatePreview` & `/coupons/available` + `CheckoutScreen` |
| **Payments & Checkout** | `cod_floating_cash_limit_enabled` | Boolean | `true` | `DeliveryDispatchService` COD limit filter + `EarningsScreen` COD card |
| **Discovery & Growth** | `shop_discovery_radius_km` | Boolean + `value` (`0.5–20000` km) | `true` (`"10"`) | `CustomerService` PostGIS discovery + `HomeScreen` |
| **Discovery & Growth** | `vendor_self_registration_enabled` | Boolean | `true` | `VendorsService.registerVendor` |
| **Discovery & Growth** | `delivery_partner_registration_enabled` | Boolean | `true` | `DeliveryService.getOrCreatePartner` |
| **Discovery & Growth** | `one_tap_reorder_enabled` | Boolean | `true` | `OrdersService.reorderFromOrder` (`403`) + `OrdersHistoryScreen` |
| **Discovery & Growth** | `product_variants_enabled` | Boolean | `true` | `CartService.addItem` (`403`) + `ProductDetailScreen` variant picker |
| **Auth & Engagement** | `google_login_enabled` | Boolean | `false` | `AuthService` & `AdminAuthService` |
| **Auth & Engagement** | `ratings_reviews_enabled` | Boolean | `true` | `ReviewsService` + mobile screens |

## 2. Adding a New Feature Toggle (End-to-End Checklist)

1. **Register in `apps/api/src/modules/auth/feature-flags.service.ts`**:
   - Add key to `FEATURE_FLAG_KEYS`.
   - Add default metadata (`key`, `name`, `description`, `enabled`, optional `value`) to `DEFAULT_FLAGS`.
   - If the flag needs client visibility, add it to `PublicAuthConfig` and `getPublicAuthConfig()` (and the fallback in `AuthService.getPublicAuthConfig()`).
   - If parameterized (`value`), validate bounds in `updateFlag()` before persisting and updating `flagCache`.
2. **Enforce in Backend Domain Service**:
   - Inject `@Optional() private readonly featureFlagsService?: FeatureFlagsService` so unit tests constructing services directly do not break.
   - Check `await this.featureFlagsService.isEnabled(FEATURE_FLAG_KEYS.YOUR_KEY)` and throw `ForbiddenException` or `ServiceUnavailableException` with a clear user-facing message.
3. **Wire Super Admin UI (`apps/admin-panel/src/app/settings/page.tsx`)**:
   - Add category metadata in `FLAG_META` (`Operations`, `Payments & Checkout`, `Discovery & Growth`, `Auth & Engagement`).
   - Show feedback via `useToast()` (`toast.success` / `toast.error` / `toast.warning`).
4. **Wire Mobile App (`apps/mobile-app`)**:
   - Add the field to `PublicAuthConfig` in `src/services/authService.ts`.
   - Expose it with a safe default in `src/hooks/useFeatureFlags.ts`.
5. **Audit & Tests**:
   - Every `updateFlag()` mutation automatically writes a `FEATURE_FLAG_UPDATED` entry to `AuditLog`.
   - Add unit test coverage in `apps/api/src/modules/auth/__tests__/google-auth-feature-flag.spec.ts`.
