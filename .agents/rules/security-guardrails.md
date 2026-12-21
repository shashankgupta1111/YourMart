---
trigger: always_on
description: Mandatory OWASP, authentication, RBAC, cryptography, secrets, and input-validation security guardrails across the YourMart monorepo.
---

# YourMart Security Guardrails

Follow these security rules without exception across `apps/api`, `apps/admin-panel`, `apps/mobile-app`, and `infrastructure/`:

## 1. Secrets & Credentials Hygiene
- **Never hardcode secrets or signing passwords in source files**: Do not commit or embed fallback production passwords (e.g. Android `release.keystore` passwords in `build.gradle`, Razorpay live keys, JWT secrets, or database URLs). Production builds and startups MUST fail fast when required secrets are missing or set to dev defaults.
- **Keep `.env` out of git**: Never commit `.env` or `apps/api/.env`; only `.env.example` with placeholder values may be tracked.

## 2. Cryptography & Randomness
- **CSPRNG Only for Security Codes**: All OTPs (login OTP, delivery handover OTP), session tokens, and verification codes MUST use Node `crypto.randomInt(...)` or `crypto.randomBytes(...)`. Never use `Math.random()` for OTPs or tokens.
- **Constant-Time Verification**: Verify webhook signatures (Razorpay HMAC-SHA256) and token hashes using `crypto.timingSafeEqual`.

## 3. Authentication, RBAC & Route Protection
- **Explicit Role Guards on Every Role-Scoped Controller**: Every `/admin/*`, `/vendor/*`, and `/delivery/*` controller MUST enforce `@UseGuards(JwtAuthGuard, RolesGuard)` with explicit `@Roles(...)` (plus `ResourceOwnershipGuard` where tenant/shop ownership applies).
- **Rate Limiting on All Public Auth Endpoints**: Every `@Public()` auth route (`send-otp`, `verify-otp`, `login`, `google`, `refresh`) MUST have an explicit `@RateLimit(...)` decorator.
- **Admin Panel Server-Side Route Guard**: Protect all non-`/login` routes in `apps/admin-panel` via cookie-based `redirects()` in `apps/admin-panel/next.config.js` (checking `ym_admin_access` / `ym_admin_refresh`) in addition to API-level `JwtAuthGuard` + `RolesGuard`. Do **not** add `apps/admin-panel/src/middleware.ts` (Next.js Edge middleware is rejected by Vercel Services deployments).
- **Secure Cookie Flags**: Admin session cookies MUST use `httpOnly: true`, `sameSite: 'lax'` (or `'strict'`), and `secure: true` in production.

## 4. Injection, Mass Assignment & Data Exposure
- **Zero Unsafe Raw SQL**: Never use `$queryRawUnsafe` or `$executeRawUnsafe` with string interpolation. All PostGIS queries must use parameterized `Prisma.sql`.
- **Strict Input Validation**: Keep `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })` globally enabled so unwhitelisted fields cannot trigger mass assignment.
- **Strict Production CORS**: Never allow `*` or `localhost` origins when `NODE_ENV === 'production'`; `CORS_ORIGINS` must be explicitly configured.
- **PII, OTP & Document Isolation**:
  - Never expose unassigned customer phone/address details or order records to delivery partners (`OrdersService.getOrderById` and `DeliveryService.recordLocation` MUST verify an `ACCEPTED` `DeliveryAssignment`).
  - Never return delivery handover `otp` in driver-facing responses (`acceptJob`, `getActiveDelivery`); omit `otp` explicitly.
  - Serve vendor KYC documents only via authenticated admin/owner endpoints and validate URLs with `sanitizeExternalUrl()` (`http:`/`https:` or relative `/`) before rendering `<a href>` to prevent `javascript:` XSS.
- **Error Sanitization & Revocation**:
  - Never leak raw internal `500` error messages in production; map Prisma `P2002`/`P2025`/`P2003` errors to `409`/`404`/`400`.
  - Strip `passwordHash` from all user responses and immediately revoke active refresh tokens when suspending a user account.
- **Concurrency & Deadlock Prevention**:
  - Always sort batch inventory items by `shopProductId` inside `InventoryService` transactions to prevent PostgreSQL deadlocks.
  - Enforce `@Roles(UserRole.CUSTOMER)` on `CartController`, `CheckoutController`, and customer-only `OrdersController` actions, and restrict customer order cancellation to `PENDING` / `ACCEPTED` states.
