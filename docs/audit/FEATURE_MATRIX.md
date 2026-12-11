# YourMart — Feature & Capability Matrix

> **Audit Date:** 2026-12-11  
> **Auditor:** Agent 1 (Repository Auditor)  
> **Legend:**  
> - **Implemented:** Real business logic / API integration present and functional against database or backend.  
> - **Partial:** Core logic or UI exists, but missing key production pieces (e.g., stubbed external provider, missing PostGIS, missing verification action, or missing pagination/edge cases).  
> - **Mocked:** UI screen or store renders static/hardcoded local data with no backend API calls.  
> - **Missing:** Not implemented in source code.  
> - **N/A:** Not applicable to this surface.

---

## 1. Authentication, Accounts & Sessions

| Capability | Backend API (`apps/api`) | Mobile Apps (`apps/*-app`) | Admin Panel (`apps/admin-panel`) | Source Evidence & Notes |
|---|---|---|---|---|
| Phone OTP Request (`POST /auth/send-otp`) | **Partial** | **Missing** | **Missing** | `otp.service.ts` generates/stores OTP in Redis with cooldown, but SMS dispatch is logged only (no MSG91/Twilio). |
| Phone OTP Verify & Login (`POST /auth/verify-otp`) | **Partial** | **Missing** | **Missing** | `auth.service.ts` issues JWT + rotating refresh token; hardcoded bypass `9999999999`/`123456` remains in `otp.service.ts:68`. Mobile `authStore.ts` hardcodes `isAuthenticated: true`. |
| Rotating Refresh Token (`POST /auth/refresh`) | **Implemented** | **Missing** | **Missing** | `token.service.ts` implements SHA-256 hashed rotation + revoked-token reuse detection. |
| Logout & Session Revocation (`POST /auth/logout`) | **Implemented** | **Mocked** | **Missing** | `auth.service.ts:242` revokes token(s). Mobile `authStore.logout()` only clears local Zustand state. |
| Separate Customer / Vendor / Delivery Accounts & Workspace Selector | **Missing** | **Missing** | **N/A** | `User.phone` is `@unique` with a single `UserRole` enum (`schema.prisma:96-103`). Required by Production Plan for unified `apps/mobile-app`. |
| Admin Secure Login (`/login` + `httpOnly` Cookie Session) | **Partial** | **N/A** | **Missing** | Backend supports `ADMIN` role + 7 `AdminRoleType` sub-roles, but admin panel has no `/login` route and reads `localStorage.getItem('ym_admin_token')` (`apps/admin-panel/src/lib/api.ts:19`). |
| Device Token Registration (`POST /auth/device-token`) | **Implemented** | **Missing** | **N/A** | `auth.controller.ts:83` persists `DeviceToken`; mobile apps do not integrate FCM or call this endpoint. |

---

## 2. Customer Experience

| Capability | Backend API (`apps/api`) | Customer App (`apps/customer-app`) | Admin Panel (`apps/admin-panel`) | Source Evidence & Notes |
|---|---|---|---|---|
| Home Discovery Feed (`GET /customer/home`) | **Implemented** | **Mocked** | **N/A** | `customer.controller.ts:27`; `HomeScreen.tsx` renders static shop/category lists. |
| Nearby Shops Discovery (`GET /customer/shops/nearby`) | **Partial** | **Mocked** | **N/A** | `customer.service.ts:42-92` filters in-memory with Haversine instead of PostGIS `ST_DWithin`. |
| Saved Addresses CRUD (`/customer/addresses`) | **Implemented** | **Missing** | **N/A** | `customer.controller.ts:46-77` implements full CRUD with default-address switching; no mobile address management screen wired. |
| Shop Detail & Product Catalogue (`GET /shops/:shopId/products`, `/products/:id`) | **Implemented** | **Mocked** | **N/A** | `products.controller.ts:26-37`; `ShopScreen.tsx` renders static product arrays. |
| Catalogue Search (`GET /catalogue/search`) | **Implemented** | **Mocked** | **N/A** | `products.controller.ts:45` supports text/category/price filtering; mobile search is local/static. |
| Product Variants Selection | **Partial** | **Missing** | **N/A** | `ProductVariant` model exists (`schema.prisma:408`), but `CartItem`/`OrderItem` reference `shopProductId` only (no `variantId` FK). |
| Isolated Single-Shop Cart (`/cart`, `/cart/items`) | **Implemented** | **Mocked** | **N/A** | `cart.controller.ts:25-64` enforces single-shop cart in DB; `cartStore.ts` enforces it locally in memory without API sync. |
| Checkout Fee Preview (`POST /checkout/preview`) | **Implemented** | **Mocked** | **N/A** | `checkout.controller.ts:28` computes subtotal, distance delivery fee, ₹10 packaging, 5% GST, coupons; `CheckoutScreen.tsx` uses local calculation. |
| Order Placement (`POST /checkout/create-order`) | **Implemented** | **Mocked** | **N/A** | `checkout.controller.ts:40` atomically reserves stock via `InventoryService.reserveStockBatch()`. |
| Order History & Detail (`GET /orders`, `GET /orders/:id`) | **Implemented** | **Mocked** | **Implemented** | `orders.controller.ts:23-40`; `OrdersHistoryScreen.tsx` is static; admin `/orders` calls `GET /admin/orders`. |
| Customer Order Cancellation (`POST /orders/:id/cancel`) | **Implemented** | **Mocked** | **N/A** | `orders.controller.ts:50` validates state machine and calls `releaseStockBatch()`. |
| Live Order Tracking | **Partial** | **Mocked** | **Missing** | Order status history persisted in DB; no Socket.IO live updates or map polyline. `OrderTrackingScreen.tsx` uses static steps/PIN. |
| Reviews & Ratings | **Missing** | **Missing** | **Missing** | `Review` model exists in `schema.prisma:722`, but **no controller or service endpoints** exist in `apps/api`. |

---

## 3. Vendor Operations

| Capability | Backend API (`apps/api`) | Vendor App (`apps/vendor-app`) | Admin Panel (`apps/admin-panel`) | Source Evidence & Notes |
|---|---|---|---|---|
| Vendor Registration & Profile (`POST /vendor/register`, `GET/PUT /vendor/profile`) | **Implemented** | **Mocked** | **Implemented** | `vendors.controller.ts:26-43`; `vendorStore.ts` hardcodes `Royal Fruits & Veggies LLP`. |
| Vendor KYC Document Upload (`POST /vendor/documents`) | **Partial** | **Missing** | **Implemented** | `vendors.controller.ts:56` stores `fileUrl` metadata only; no S3/MinIO presigned upload endpoint. Admin `/vendors` approves/rejects KYC. |
| Vendor Delivery Staff CRUD (`POST/GET /vendor/staff`) | **Implemented** | **Missing** | **N/A** | `vendors.controller.ts:69-82`; no mobile screen for managing vendor delivery staff. |
| Multi-Shop CRUD (`POST/GET/PUT /vendor/shops`) | **Implemented** | **Mocked** | **Partial** | `shops.controller.ts:27-57`; `ShopSettingsScreen.tsx` is local-only. Admin `/shops` lists shops but does not wire `POST /admin/shops/:id/verify`. |
| Shop Operating Hours & Delivery Settings (`PUT /:id/hours`, `PUT /:id/delivery-settings`, `PUT /:id/toggle-open`) | **Implemented** | **Mocked** | **N/A** | `shops.controller.ts:71-99`; `vendorStore.toggleShopOpen()` only flips local boolean. |
| Shop Product Catalogue & Bulk Import (`/vendor/shops/:shopId/products`, `/bulk`) | **Implemented** | **Mocked** | **Partial** | `vendor-products.controller.ts:29-80`; `CatalogueScreen.tsx` renders static items. Admin master catalogue endpoints exist (`admin-products.controller.ts`) with no admin UI page. |
| Inventory & Low-Stock Alerts (`/vendor/shops/:shopId/inventory`) | **Partial** | **Mocked** | **N/A** | `inventory.controller.ts:24-52`; **bug:** `effectiveStock = quantity - reservedQuantity` double-subtracts reserved stock (`inventory.service.ts:37,72,220,256`). |
| Live Order Lifecycle (`GET /vendor/orders`, `accept`, `reject`, `preparing`, `ready`) | **Implemented** | **Mocked** | **Implemented** | `vendor-orders.controller.ts:26-109` enforces state machine + stock release on reject; `LiveOrdersScreen.tsx` mutates local state only. |
| Vendor Subscriptions & Invoices (`/subscriptions/*`) | **Partial** | **Mocked** | **Implemented** | `subscriptions.controller.ts:29-84` auto-seeds plans, checks entitlements, generates invoice records; Razorpay order creation is stubbed and PDF file generation is absent. `SubscriptionScreen.tsx` is static. |
| Vendor Sales & Order Reports | **Missing** | **Mocked** | **Partial** | `DashboardScreen.tsx` displays hardcoded KPI numbers; no dedicated vendor analytics/reporting endpoint in `apps/api`. |

---

## 4. Delivery Fleet Operations

| Capability | Backend API (`apps/api`) | Delivery App (`apps/delivery-app`) | Admin Panel (`apps/admin-panel`) | Source Evidence & Notes |
|---|---|---|---|---|
| Delivery Partner Onboarding (`POST /delivery/register`) | **Implemented** | **Missing** | **Implemented** | `delivery.controller.ts:31`; Admin `/delivery` lists partners and calls `POST /admin/delivery/partners/:id/approve`. |
| Online / Offline Availability (`POST /delivery/availability`) | **Implemented** | **Mocked** | **Implemented** | `delivery.controller.ts:41`; `driverStore.toggleOnline()` only toggles local boolean. |
| PII-Redacted Nearby Job Feed (`GET /delivery/jobs`) | **Implemented** | **Mocked** | **N/A** | `delivery.controller.ts:51` hides customer phone/exact address prior to acceptance; `JobsFeedScreen.tsx` renders static cards. |
| Atomic Job Claim (`POST /delivery/jobs/:id/accept`) | **Implemented** | **Mocked** | **N/A** | `delivery.controller.ts:65` atomically transitions `UNASSIGNED -> ASSIGNED` and creates 6-digit OTP. |
| Active Trip, Pickup & Handover OTP (`GET /delivery/active`, `picked-up`, `delivered`) | **Implemented** | **Mocked** | **N/A** | `delivery.controller.ts:58,76,86` verifies 6-digit OTP and settles COD; `ActiveTripScreen.tsx` uses local state. |
| Driver GPS Telemetry (`POST /delivery/jobs/:id/location`) | **Implemented** | **Missing** | **Missing** | `delivery.controller.ts:98` records `DeliveryTrackingEvent`, but no background GPS watcher in mobile and no Socket.IO broadcast. |
| Driver Earnings & History (`GET /delivery/earnings`) | **Implemented** | **Mocked** | **N/A** | `delivery.controller.ts:109`; `EarningsScreen.tsx` renders static figures. |

---

## 5. Payments, Settlements & Refunds

| Capability | Backend API (`apps/api`) | Mobile Apps (`apps/*-app`) | Admin Panel (`apps/admin-panel`) | Source Evidence & Notes |
|---|---|---|---|---|
| Razorpay Order Creation (`POST /payments/razorpay/order`) | **Partial (Stubbed)** | **Missing** | **N/A** | `razorpay.service.ts:27-43` generates local `order_<hex>` instead of calling Razorpay REST API/SDK. |
| Client Payment Signature Verification (`POST /payments/razorpay/verify`) | **Partial** | **Missing** | **N/A** | HMAC-SHA256 verification implemented (`razorpay.service.ts:48-72`), but `verifyOrderPayment()` does **not** call `InventoryService.commitStockBatch()`. |
| Idempotent Webhook Processor (`POST /payments/razorpay/webhook`) | **Partial** | **N/A** | **N/A** | `payments.service.ts:177-253` verifies HMAC and deduplicates via `PaymentWebhookEvent`, but does **not** call `commitStockBatch()`, uses `payload: any`, and falls back to `evt_${Date.now()}`. |
| Cash on Delivery (COD) Settlement | **Implemented** | **Mocked** | **Implemented** | `DeliveryService` marks COD payment `COMPLETED` upon OTP-verified delivery. |
| Admin Refunds (`POST /admin/payments/refund`, `GET /admin/payments/:id`) | **Partial** | **N/A** | **Missing** | `payments.service.ts:258-333` records DB refund + audit log without calling Razorpay Refund API; 2 unit tests failing in `payments.service.spec.ts`; **no Admin UI page for payments/refunds**. |
| Financial Reports & Vendor Payouts | **Missing** | **Missing** | **Missing** | No payout ledger, settlement reconciliation, or financial export endpoints/pages exist yet. |

---

## 6. Realtime, Background Jobs, Push & Storage

| Capability | Backend API (`apps/api`) | Mobile Apps (`apps/*-app`) | Admin Panel (`apps/admin-panel`) | Source Evidence & Notes |
|---|---|---|---|---|
| Socket.IO Realtime Gateway (`/realtime/`) | **Missing** | **Missing** | **Missing** | Nginx proxies `/realtime/` (`infrastructure/nginx/nginx.conf:63`), but `@nestjs/websockets` / `socket.io` are not installed or implemented in `apps/api`. |
| BullMQ Background Queues & 15-Min Stock Reservation Expiry | **Missing** | **N/A** | **N/A** | `STOCK_RESERVATION_TTL_MINUTES = 15` defined in `@yourmart/shared-constants`, but `bullmq` is not installed and no expiry worker exists. |
| Firebase Cloud Messaging (FCM) Push Notifications | **Missing** | **Missing** | **N/A** | `DeviceToken` table and `POST /auth/device-token` exist, and `.env.example` lists Firebase vars, but `firebase-admin` is not installed and no notification dispatch or persistence (`Notification` model) exists. |
| S3 / MinIO Object Storage & Presigned Uploads | **Missing** | **Missing** | **Missing** | MinIO container is configured in `docker-compose.yml` and `.env.example`, but `@aws-sdk/client-s3` is not installed and no upload service exists. |

---

## 7. Admin & Platform Governance

| Capability | Backend API (`apps/api`) | Mobile Apps | Admin Panel (`apps/admin-panel`) | Source Evidence & Notes |
|---|---|---|---|---|
| Executive Dashboard KPIs (`GET /admin/dashboard`) | **Implemented** | **N/A** | **Implemented** | `admin.controller.ts:33`; `apps/admin-panel/src/app/page.tsx` fetches KPIs with demo fallback. |
| Vendor KYC Review (`GET /admin/vendors`, `approve`, `reject`) | **Implemented** | **N/A** | **Implemented** | `admin-vendors.controller.ts`; `apps/admin-panel/src/app/vendors/page.tsx` wires list, approve, and reject. |
| Shop Verification (`GET /admin/shops`, `POST /admin/shops/:id/verify`) | **Implemented** | **N/A** | **Partial** | `apps/admin-panel/src/app/shops/page.tsx` fetches `/admin/shops` but does not wire the `verify` POST action. |
| Platform Order Monitoring (`GET /admin/orders`) | **Implemented** | **N/A** | **Implemented** | `admin.controller.ts:40`; `apps/admin-panel/src/app/orders/page.tsx`. |
| User Directory & Suspend/Activate (`GET /admin/users`, `PUT /admin/users/:id/status`) | **Implemented** | **N/A** | **Implemented** | `admin.controller.ts:47-54`; `apps/admin-panel/src/app/users/page.tsx`. |
| Subscription Plans & Complimentary Grants (`/admin/subscriptions/*`) | **Implemented** | **N/A** | **Implemented** | `admin-subscriptions.controller.ts`; `apps/admin-panel/src/app/subscriptions/page.tsx`. |
| Delivery Partner KYC (`GET /admin/delivery/partners`, `approve`) | **Implemented** | **N/A** | **Implemented** | `admin-delivery.controller.ts`; `apps/admin-panel/src/app/delivery/page.tsx`. |
| Coupons CRUD (`GET/POST /admin/coupons`) | **Implemented** | **N/A** | **Implemented** | `admin.controller.ts:83-90`; `apps/admin-panel/src/app/coupons/page.tsx`. |
| Audit Logs (`GET /admin/audit-logs`) | **Implemented** | **N/A** | **Implemented** | `admin.controller.ts:65`; `apps/admin-panel/src/app/audit-logs/page.tsx`. |
| Admin Role & Permission Management UI | **Partial** | **N/A** | **Missing** | `Role`, `Permission`, `UserRoleMapping`, `RolePermission` models exist in Prisma, but no admin CRUD endpoints or UI exist for managing admin sub-roles/permissions. |
| Dynamic Categories & Master Catalogue UI | **Implemented** | **N/A** | **Missing** | `categories.controller.ts` and `admin-products.controller.ts` exist, but no corresponding admin UI pages exist. |
