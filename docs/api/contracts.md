# YourMart — REST API Contracts (`api/v1`)

> **Base URL:** `/api/v1`  
> **Swagger UI:** `/api/docs`  
> **Auth:** `Authorization: Bearer <accessToken>` (15m JWT) or `ym_admin_access` `httpOnly` cookie for Admin endpoints.

---

## 1. Standard Envelopes

### Success Response
```json
{
  "success": true,
  "data": {},
  "message": "Optional human-readable message",
  "meta": {
    "timestamp": "2026-12-11T12:00:00.000Z",
    "page": 1,
    "limit": 20,
    "total": 100,
    "totalPages": 5
  }
}
```

### Error Response
```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Access denied: This order was not placed with your shop",
    "details": []
  }
}
```

---

## 2. Authentication & Account Context

All mobile OTP flows require explicit `accountType` (`CUSTOMER` | `VENDOR` | `DELIVERY_PARTNER`) to maintain strict per-role identity isolation on composite `(phone, role)`.

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/auth/send-otp` | Public | Send 6-digit OTP scoped by `{ phone, accountType }` |
| `POST` | `/auth/verify-otp` | Public | Verify OTP, issue scoped `{ accessToken, refreshToken, user }` |
| `POST` | `/auth/refresh` | Public | Rotate refresh token and return fresh scoped token pair |
| `POST` | `/auth/logout` | Bearer | Revoke current refresh token session |
| `POST` | `/auth/register-device` | Bearer | Register FCM token scoped to `(userId, deviceToken)` |

---

## 3. Customer Discovery, Addresses & Catalogue

| Method | Path | Auth | Query / Body | Description |
|---|---|---|---|---|
| `GET` | `/customer/home` | Public | `lat?`, `lng?` | Top active categories + up to 10 nearby open shops |
| `GET` | `/customer/shops/nearby` | Public | `lat`, `lng`, `radiusKm?` (default 10), `categoryId?`, `search?`, `page?` (1), `limit?` (20, max 50) | PostGIS `ST_DWithin` nearby deliverable shops sorted by distance |
| `GET` | `/customer/addresses` | Bearer (`ResourceOwnershipGuard`) | — | List authenticated customer's saved addresses |
| `POST` | `/customer/addresses` | Bearer (`ResourceOwnershipGuard`) | `CreateAddressDto` | Add delivery address with coordinates |
| `PUT` | `/customer/addresses/:id` | Bearer (`ResourceOwnershipGuard`) | `UpdateAddressDto` | Update owned delivery address (`403` if not owner) |
| `DELETE` | `/customer/addresses/:id` | Bearer (`ResourceOwnershipGuard`) | — | Delete owned delivery address (`403` if not owner) |
| `GET` | `/product-categories` | Public | — | List active product category hierarchy |
| `GET` | `/shops/:shopId/products` | Public | `page?`, `limit?`, `search?`, `categoryId?`, `minPrice?`, `maxPrice?`, `inStockOnly?`, `sortBy?`, `sortOrder?` | Paginated shop product listings |
| `GET` | `/products/:id` | Public | — | Shop product detail with inventory and variants |
| `GET` | `/catalogue/search` | Public | `q`, `categoryId?` | Search master product catalogue |

---

## 4. Cart, Checkout & Customer Orders

| Method | Path | Auth | Query / Body | Description |
|---|---|---|---|---|
| `GET` | `/cart` | Bearer (`ResourceOwnershipGuard`) | — | Active cart with live available stock (`effectiveStock = max(quantity, 0)`) |
| `POST` | `/cart/items` | Bearer (`ResourceOwnershipGuard`) | `AddCartItemDto` | Add item (`409` on cross-shop conflict unless `replaceExisting: true`) |
| `PUT` | `/cart/items/:id` | Bearer (`ResourceOwnershipGuard`) | `UpdateCartItemDto` | Update quantity (`0` removes item) |
| `DELETE` | `/cart/items/:id` | Bearer (`ResourceOwnershipGuard`) | — | Remove single item |
| `DELETE` | `/cart` | Bearer (`ResourceOwnershipGuard`) | — | Clear entire cart |
| `POST` | `/checkout/preview` | Bearer (`ResourceOwnershipGuard`) | `CheckoutPreviewDto` | Deterministic subtotal, delivery fee, ₹10 packaging, 5% GST, coupon discount & live stock check |
| `POST` | `/checkout/create-order` | Bearer (`ResourceOwnershipGuard`) | `CreateOrderDto` | Atomically reserves stock (`quantity -= n`, `reserved_quantity += n`), snapshots order, clears cart |
| `GET` | `/orders` | Bearer (`ResourceOwnershipGuard`) | `page?` (1), `limit?` (20) | Paginated customer order history |
| `GET` | `/orders/:id` | Bearer (`ResourceOwnershipGuard`) | — | Order detail with ownership enforcement |
| `POST` | `/orders/:id/cancel` | Bearer (`ResourceOwnershipGuard`) | `{ reason? }` | Cancel order while `PENDING` or `ACCEPTED` and release reserved stock |

---

## 5. Vendor Self-Service, Shops, Inventory & Orders

All vendor routes enforce `JwtAuthGuard`, `RolesGuard` (`VENDOR` where applicable), and `ResourceOwnershipGuard`. Vendor identity is resolved from `Vendor.id` (`user.vendorId` or DB lookup by `userId`), never `user.sub`.

| Method | Path | Auth | Query / Body | Description |
|---|---|---|---|---|
| `POST` | `/vendor/register` | Bearer | `RegisterVendorDto` | Submit or re-submit vendor KYC onboarding |
| `GET` | `/vendor/profile` | Bearer | — | Fetch vendor profile, documents, shops, and active subscription |
| `PUT` | `/vendor/profile` | Bearer | `UpdateVendorDto` | Update vendor business details |
| `POST` | `/vendor/documents` | Bearer | `UploadDocumentDto` | Attach uploaded KYC document URL |
| `POST` | `/vendor/staff` | Bearer | `CreateStaffDto` | Add private delivery staff (scoped via composite `(phone, VENDOR)`) |
| `GET` | `/vendor/staff` | Bearer | — | List vendor delivery staff |
| `POST` | `/vendor/shops` | Bearer (`VENDOR`) | `CreateShopDto` | Create shop (enforces KYC approval & plan shop quota) |
| `GET` | `/vendor/shops` | Bearer (`VENDOR`) | — | List shops owned by vendor |
| `GET` | `/vendor/shops/:id` | Bearer (`VENDOR`) | — | Get owned shop details (`403` if another vendor's shop) |
| `PUT` | `/vendor/shops/:id` | Bearer (`VENDOR`) | `UpdateShopDto` | Update owned shop metadata |
| `PUT` | `/vendor/shops/:id/hours` | Bearer (`VENDOR`) | `UpdateHoursDto` | Update 7-day operating schedule |
| `PUT` | `/vendor/shops/:id/delivery-settings` | Bearer (`VENDOR`) | `UpdateDeliverySettingsDto` | Update delivery mode & fee rules |
| `PUT` | `/vendor/shops/:id/toggle-open` | Bearer (`VENDOR`) | — | Toggle shop open/closed |
| `POST` | `/vendor/shops/:shopId/products` | Bearer (`VENDOR`) | `CreateShopProductDto` | List product in owned shop (enforces plan quota) |
| `GET` | `/vendor/shops/:shopId/products` | Bearer (`VENDOR`) | `FilterProductsDto` (`page`, `limit`, filters) | Paginated owned shop products (`403` if not owner) |
| `PUT` | `/vendor/shops/:shopId/products/:id` | Bearer (`VENDOR`) | `UpdateShopProductDto` | Update shop product listing |
| `DELETE` | `/vendor/shops/:shopId/products/:id` | Bearer (`VENDOR`) | — | Soft-deactivate shop product |
| `POST` | `/vendor/shops/:shopId/products/bulk` | Bearer (`VENDOR`) | `BulkImportProductsDto` | Bulk import shop products |
| `GET` | `/vendor/shops/:shopId/inventory` | Bearer (`VENDOR`) | — | Full shop inventory (`effectiveStock = max(quantity, 0)`) |
| `GET` | `/vendor/shops/:shopId/inventory/low-stock` | Bearer (`VENDOR`) | `threshold?` (5) | Items at or below low-stock threshold |
| `PUT` | `/vendor/shops/:shopId/inventory/:shopProductId` | Bearer (`VENDOR`) | `UpdateStockDto` | Update available shelf stock count |
| `GET` | `/vendor/orders` | Bearer (`VENDOR`) | `shopId?`, `status?`, `page?` (1), `limit?` (20) | Paginated incoming orders scoped to vendor's shops |
| `GET` | `/vendor/orders/:id` | Bearer (`VENDOR`) | — | Get order detail (`403` if order belongs to another vendor) |
| `POST` | `/vendor/orders/:id/accept` | Bearer (`VENDOR`) | — | Transition `PENDING -> ACCEPTED` |
| `POST` | `/vendor/orders/:id/reject` | Bearer (`VENDOR`) | `{ reason? }` | Transition `PENDING -> REJECTED` and release reserved stock |
| `POST` | `/vendor/orders/:id/preparing` | Bearer (`VENDOR`) | — | Transition `ACCEPTED -> PREPARING` |
| `POST` | `/vendor/orders/:id/ready` | Bearer (`VENDOR`) | — | Transition `PREPARING -> READY_FOR_PICKUP` |

---

## 6. Object Storage Presigned Uploads (`YM-013`)

| Method | Path | Auth | Body | Description |
|---|---|---|---|---|
| `POST` | `/storage/presign-upload` | Bearer (`ResourceOwnershipGuard`) | `{ purpose, mimeType, sizeBytes, fileName? }` | Generates AWS Signature V4 presigned `PUT` URL for S3/MinIO |

### Upload Policy (`FILE_UPLOAD_LIMITS`)
- `KYC_DOCUMENT`: max **10 MB**, allowed MIME types: `application/pdf`, `image/jpeg`, `image/png`. Key prefix: `kyc-documents/{userId}/{uuid}.{ext}`.
- `PRODUCT_IMAGE`: max **5 MB**, allowed MIME types: `image/jpeg`, `image/png`, `image/webp`. Key prefix: `product-images/{userId}/{uuid}.{ext}`.
- `SHOP_IMAGE`: max **5 MB**, allowed MIME types: `image/jpeg`, `image/png`, `image/webp`. Key prefix: `shop-images/{userId}/{uuid}.{ext}`.

### Response Payload
```json
{
  "uploadUrl": "http://localhost:9000/yourmart-assets/product-images/<userId>/<uuid>.jpg?X-Amz-Algorithm=AWS4-HMAC-SHA256&...",
  "publicUrl": "http://localhost:9000/yourmart-assets/product-images/<userId>/<uuid>.jpg",
  "objectKey": "product-images/<userId>/<uuid>.jpg",
  "bucket": "yourmart-assets",
  "method": "PUT",
  "headers": {
    "Content-Type": "image/jpeg"
  },
  "expiresInSeconds": 900
}
```
Clients upload directly via `PUT uploadUrl` with the returned `headers` (without API `Authorization` header), e.g., using `YourMartApiClient.uploadToPresignedUrl()`.

---

## 7. Admin Operations

| Method | Path | Auth | Query / Body | Description |
|---|---|---|---|---|
| `GET` | `/admin/vendors` | Bearer/Cookie (`ADMIN`) | `page?`, `limit?`, `status?`, `search?` | Paginated vendor applications |
| `GET` | `/admin/vendors/:id` | Bearer/Cookie (`ADMIN`) | — | Vendor KYC details |
| `POST` | `/admin/vendors/:id/approve` | Bearer/Cookie (`ADMIN`) | — | Approve vendor KYC & audit log |
| `POST` | `/admin/vendors/:id/reject` | Bearer/Cookie (`ADMIN`) | `RejectVendorDto` | Reject vendor KYC with reason |
| `GET` | `/admin/shops` | Bearer/Cookie (`ADMIN`) | `page?`, `limit?`, `search?`, `isVerified?` | Paginated platform shops |
| `POST` | `/admin/shops/:id/verify` | Bearer/Cookie (`ADMIN`) | `{ isVerified: boolean }` | Verify/unverify shop for customer discovery |
| `POST` | `/admin/catalogue/categories` | Bearer/Cookie (`ADMIN`) | `CreateProductCategoryDto` | Create master product category |
| `POST` | `/admin/catalogue/products` | Bearer/Cookie (`ADMIN`) | `CreateProductDto` | Add master catalogue product |
