---
trigger: glob
globs: "{apps/api/**/*,apps/mobile-app/**/*,packages/shared-utils/**/*}"
description: Enforces Super Admin feature toggle architecture, Indian phone validation, and native GPS map standards.
---

# YourMart Feature Flags, Phone Validation & Geolocation Rules

1. **Feature Flag Governance**:
   - Register every new platform toggle in `FEATURE_FLAG_KEYS` and `DEFAULT_FLAGS` inside `apps/api/src/modules/auth/feature-flags.service.ts`.
   - Use `FeatureFlag.value` for parameterized toggles (e.g., `shop_discovery_radius_km`), validate bounds on both backend and admin UI, and log every update to `AuditLog`.
   - Inject `@Optional() private readonly featureFlagsService?: FeatureFlagsService` in domain services so isolated unit tests remain backwards-compatible.
   - Expose client-visible flags via `getPublicAuthConfig()` (`/api/v1/auth/config`) and consume them in mobile via `useFeatureFlags()`.
2. **Phone Number Validation**:
   - Use `sanitizeIndianPhoneInput()` and `validateIndianPhoneInput()` from `@yourmart/shared-utils` on all Indian phone entry fields.
   - Enforce 10 digits starting with `6–9` (`/^[6-9]\d{9}$/`), gracefully stripping pasted `+91` or leading `0` prefixes.
3. **Geolocation & Map Picker**:
   - Use `NativeModules.DeviceLocation.getCurrentPosition(timeoutMs)` (backed by `DeviceLocationModule.kt` / `DeviceLocationModule.m`) before falling back to `navigator.geolocation` or IP lookup.
   - Preserve exact user-pinned coordinates during reverse geocoding (`preserveCoordinate: true`); never snap a user's dropped pin to Nominatim's polygon centroid.
   - Keep `MapAddressPickerModal` initialization gated on `visible` opening (`false -> true`) and memoize `initialCoordinate` in parent screens.
