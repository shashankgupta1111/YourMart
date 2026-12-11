# YourMart — Phase 1 Security Audit & Hardening Report

> **Audit & Hardening Phase:** Phase 1 (Tasks YM-009, YM-010, YM-011)  
> **Owner:** Agent 4 (`security-architect` / Security Engineer)  
> **Date:** 2026-12-11  
> **Canonical References:** [IMPLEMENTATION_PLAN.md](../architecture/IMPLEMENTATION_PLAN.md) · [TECHNICAL_DEBT.md](../audit/TECHNICAL_DEBT.md) · [AGENTS.md](../../AGENTS.md)

---

## 1. Executive Summary

Phase 1 security hardening closes the critical (`P0`) and high-priority (`P1`) authentication, session isolation, secret management, and CORS vulnerabilities identified in the Phase 0 codebase audit, while preparing the authentication contracts for multi-role `(phone, role)` identity isolation across Customer, Vendor, and Delivery Partner workspaces.

All changes preserve backward compatibility for existing `CUSTOMER` callers while enforcing strict account workspace boundaries (`accountType`), rejecting `ADMIN` access on mobile OTP endpoints, eliminating production OTP bypasses and hardcoded secret fallbacks, and locking down API CORS configuration.

---

## 2. Phase 1 Findings & Implemented Remediations

| Finding ID | Debt / Defect Ref | Severity | Vulnerability / Gap | Remediation Implemented (Phase 1) | Affected Files |
|---|---|---|---|---|---|
| **SEC-001** | TD-001 / DEF-05 | **Critical (P0)** | Unconditional QA OTP bypass (`9999999999` / `123456`) active in all environments, allowing trivial authentication as seeded `SUPER_ADMIN` (`9999999999`) in production. | Strictly gated bypass behind `NODE_ENV === 'test' \|\| (NODE_ENV !== 'production' && ALLOW_TEST_OTP === 'true')`. Suppressed `devOtp` response field and raw OTP logging in production. | `apps/api/src/modules/auth/otp.service.ts`, `.env.example` |
| **SEC-002** | TD-002 / DEF-08 | **Critical (P0)** | `app.enableCors({ origin: '*', credentials: true })` allowed arbitrary cross-origin credentialed browser requests and violated the CORS specification. | Implemented `parseCorsOrigins()` parsing comma-separated `CORS_ORIGINS`. In `NODE_ENV === 'production'`, missing or wildcard (`*`) `CORS_ORIGINS` throws a fatal startup error; non-browser native mobile requests (absent `Origin` header) remain permitted. | `apps/api/src/main.ts`, `.env.example` |
| **SEC-003** | TD-003 | **Critical (P0)** | `TokenService` silently fell back to hardcoded repository secrets if `JWT_ACCESS_SECRET` was missing; `JWT_REFRESH_SECRET` was unvalidated. | Added fail-fast startup checks in `TokenService` when `NODE_ENV === 'production'`: rejects missing, short (`< 32` chars), known default, or identical `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` values. | `apps/api/src/modules/auth/token.service.ts` |
| **SEC-004** | TD-010 / DEF-01 | **High (P1)** | Single-role `User` lookup (`where: { phone }`) and un-scoped Redis OTP keys (`auth:otp:${phone}`) prevented isolated Customer, Vendor, and Delivery Partner accounts on one phone number and allowed cross-role OTP collision. | Added `accountType` (`CUSTOMER \| VENDOR \| DELIVERY_PARTNER`, rejecting `ADMIN`) to `SendOtpDto`, `VerifyOtpDto`, `sendOtpSchema`, `verifyOtpSchema`, and shared API types. Scoped OTP, cooldown, and attempt keys to `auth:otp*:${accountType}:${phone}`. Updated `AuthService` to look up/create users by `(phone, role: accountType)`. | `packages/shared-types/src/api.ts`, `packages/validation/src/index.ts`, `apps/api/src/modules/auth/*` |
| **SEC-005** | DEF-01 | **High (P1)** | `AuthService` upserted `DeviceToken` by global `deviceToken`, causing one role's login to overwrite another role's push registration on the same device. | Replaced global `deviceToken` upsert with `(userId, deviceToken)` scoped `findFirst` + `update`/`create` carrying `accountType`. | `apps/api/src/modules/auth/auth.service.ts`, `apps/api/src/modules/auth/auth.controller.ts` |
| **SEC-006** | YM-010 | **High (P1)** | JWT access tokens lacked `accountType` and `sessionId` claims; refresh rotation did not verify `record.user.role === record.accountType`. | Embedded `accountType` and `sessionId` (persisted `RefreshToken.id`) into signed JWT payloads and `AuthResponseDto`. Enforced `record.user.role === record.accountType` during refresh rotation (revoking all user tokens on mismatch) and `user.role === tokenAccountType` inside `JwtAuthGuard`, `RolesGuard`, `PermissionsGuard`, and `ResourceOwnershipGuard`. | `apps/api/src/modules/auth/token.service.ts`, `apps/api/src/modules/auth/guards/*` |
| **SEC-007** | Guard Audit | **High (P1)** | `ResourceOwnershipGuard` skipped `:vendorId` and `:partnerId` ownership checks when `user.vendorId` or `user.partnerId` was `undefined` (allowing `CUSTOMER` tokens to bypass param checks). | Updated `ResourceOwnershipGuard` to reject whenever `params.vendorId` is present and `!user.vendorId \|\| params.vendorId !== user.vendorId` (and symmetrically for `params.partnerId`). | `apps/api/src/modules/auth/guards/resource-ownership.guard.ts` |
| **SEC-008** | TD-014 | **High (P1)** | In-memory `localAttemptsStore` in `OtpService` lacked TTL expiration, causing permanent lockouts when Redis was offline; SMS dispatch was hardcoded to logger. | Added 15-minute TTL tracking and automatic pruning to `localAttemptsStore`, `localCooldownStore`, and `localOtpStore`. Extracted `SmsProvider` interface (`SMS_PROVIDER` DI token) with `DevLoggerSmsProvider`. | `apps/api/src/modules/auth/otp.service.ts`, `apps/api/src/modules/auth/auth.module.ts` |
| **SEC-009** | TD-021 | **Medium (P2)** | `AuthService` used `(this.tokenService as any).hashToken(...)` and guards used untyped `request` casts, violating the Zero-Any policy. | Exposed `TokenService.hashToken()` publicly and typed all auth services, guards, and tests without `any`. | `apps/api/src/modules/auth/*` |

---

## 3. OWASP Top 10 Alignment Summary

- **A01 Broken Access Control (BOLA/IDOR):** Fixed `ResourceOwnershipGuard` missing-claim bypass; enforced `accountType === role` across all auth guards; blocked `ADMIN` self-registration or OTP login on mobile routes.
- **A02 Cryptographic Failures:** Enforced >=32-character distinct production JWT secrets, constant-time signature & OTP comparisons (`crypto.timingSafeEqual`), and SHA-256 hashed rotating refresh tokens with reuse detection.
- **A03 Injection & Input Validation:** Synchronized Zod (`@yourmart/validation`) and NestJS `class-validator` DTOs with strict `IsIn(['CUSTOMER', 'VENDOR', 'DELIVERY_PARTNER'])` allowlists and `ValidationPipe` whitelisting.
- **A05 Security Misconfiguration:** Removed wildcard CORS (`*`) with `credentials: true`; disabled test OTP bypasses and OTP code responses in production.
- **A07 Identification & Authentication Failures:** Scoped OTP rate-limiting, cooldowns, attempt lockouts, refresh tokens, and FCM device registrations per `(accountType, phone)` / `(userId, deviceToken)`.

---

## 4. Remaining Security Items (Scheduled in Downstream Phases)

The following items fall outside Phase 1 `security-architect` file ownership and remain tracked for their respective phases and owning agents:

1. **Phase 1 — Backend Authorization & Storage (`backend-eng`):**
   - **DEF-02 (`VendorOrdersController`):** Replace `@CurrentUser('sub')` with verified `@CurrentUser('vendorId')` / `VendorGuard` so `Shop.vendorId` (`Vendor.id`) is compared against `Vendor.id` rather than `User.id`, and apply `ResourceOwnershipGuard` consistently across vendor/customer/delivery routes.
   - **TD-018 (S3/MinIO Presigned Uploads):** Implement `StorageModule` using `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` with `FILE_UPLOAD_LIMITS` MIME/size checks to eliminate arbitrary client-supplied `fileUrl` strings on KYC and product endpoints.
2. **Phase 4 — Razorpay Payment & Webhook Hardening (`payments-eng`):**
   - **TD-006 / TD-003 (`RazorpayService` & `PaymentsService`):** Remove hardcoded Razorpay fallback secrets (`rzp_test_fallback`, `razorpay_secret_fallback`), enforce fail-fast production checks for `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET`, reject webhook payloads lacking a valid event ID (removing `evt_${Date.now()}` fallback), and enforce atomic `inventory_committed_at` single-commit settlement.
3. **Phase 5 — Realtime WebSocket & Push Security (`realtime-eng`):**
   - **TD-015 / TD-017:** Enforce Bearer JWT handshake verification and room authorization (`user:{sub}`, `shop:{shopId}`, `order:{orderId}`, `admin:ops`) on the `/realtime` Socket.IO gateway; automatically deactivate invalid FCM `DeviceToken` rows on `messaging/registration-token-not-registered`.
4. **Phase 6 — Admin `httpOnly` Cookie Auth & Portal Protection (`admin-eng` + `security-architect` review):**
   - **TD-004 (`apps/admin-panel` & `apps/api/src/modules/admin/`):**
     - Implement `/api/v1/admin/auth/login` (`bcrypt.compare` against `User.passwordHash` + `UserRole.ADMIN` check), `/refresh`, `/logout`, and `/me`.
     - Issue `httpOnly`, `Secure` (production), `SameSite=Lax` cookies (`ym_admin_access` 15m, `ym_admin_refresh` 7d).
     - Extend `JwtAuthGuard` to extract `ym_admin_access` cookies alongside mobile `Authorization: Bearer` headers, paired with `Origin`/`Referer` CSRF verification on state-changing admin requests.
     - Remove `localStorage.getItem('ym_admin_token')` and silent demo data fallbacks from `apps/admin-panel/src/lib/api.ts`, and add `/login` + Next.js `middleware.ts` route protection.

---

## 5. Verification Evidence

Phase 1 security changes are verified via:
- Shared package TypeScript builds: `pnpm --filter @yourmart/shared-types build && pnpm --filter @yourmart/validation build`
- Auth module unit test suite (`otp.service.spec.ts`, `token.service.spec.ts`, `guards.spec.ts`, `auth.service.spec.ts`) covering multi-role same-phone OTP isolation, production OTP bypass rejection, production JWT secret fail-fast validation, refresh token account-type mismatch revocation, and guard ownership checks.
- API TypeScript strict check (`tsc --noEmit` inside `apps/api`).
