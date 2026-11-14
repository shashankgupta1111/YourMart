# YourMart — Standard API Specifications & Contracts

## 1. Response Envelope Standard

All responses from `/api/v1/*` must adhere to these envelopes:

### Success Response Envelope
```json
{
  "success": true,
  "data": { ... },
  "message": "Human-readable confirmation message",
  "meta": {
    "timestamp": "2026-11-14T11:40:00.000Z",
    "requestId": "req_c91f1a0e"
  }
}
```

### Paginated List Response Envelope
```json
{
  "success": true,
  "data": [ ... ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 84,
    "totalPages": 5,
    "timestamp": "2026-11-14T11:40:00.000Z"
  }
}
```

### Error Response Envelope
```json
{
  "success": false,
  "error": {
    "code": "INSUFFICIENT_STOCK",
    "message": "Requested item quantity is unavailable.",
    "details": [
      {
        "field": "items[0].quantity",
        "issue": "Only 2 units remain available."
      }
    ]
  },
  "meta": {
    "timestamp": "2026-11-14T11:40:00.000Z"
  }
}
```

## 2. Core Endpoint Index

| Method | Endpoint | Protected Role | Purpose |
|---|---|---|---|
| `GET` | `/health` | Public | Liveness probe |
| `GET` | `/health/ready` | Public | Readiness probe (DB + Redis) |
| `POST` | `/auth/send-otp` | Public | Sends 6-digit SMS OTP |
| `POST` | `/auth/verify-otp` | Public | Verifies OTP and returns JWT tokens |
| `POST` | `/auth/refresh` | Public | Rotates refresh token |
| `GET` | `/customer/shops/nearby` | Customer | PostGIS proximity shop discovery |
| `GET` | `/customer/shops/:id/products` | Customer | Shop catalogue listing |
| `POST` | `/cart/items` | Customer | Adds product to isolated shop cart |
| `POST` | `/checkout/preview` | Customer | Previews pricing, fees, and taxes |
| `POST` | `/checkout/create-order` | Customer | Reserves stock atomically and creates order |
| `POST` | `/vendor/orders/:id/accept` | Vendor | Vendor order acceptance |
| `POST` | `/vendor/orders/:id/ready` | Vendor | Order ready for dispatch |
| `POST` | `/delivery/jobs/:id/accept` | Delivery Partner | Atomic delivery assignment |
| `POST` | `/delivery/jobs/:id/location` | Delivery Partner | Live GPS location update |
| `POST` | `/admin/vendors/:id/approve` | Admin | Vendor KYC approval & activation |
