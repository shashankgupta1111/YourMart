---
name: api-design
description: REST API design conventions, OpenAPI 3.0 / Swagger documentation, URL versioning, standardized request/response envelopes, and HTTP status codes for YourMart. Use when designing new endpoints, documenting APIs with OpenAPI, or standardizing client-server contracts.
---

# REST API & OpenAPI Design for YourMart

YourMart APIs adhere to strict RESTful conventions, comprehensive OpenAPI 3.0 schemas, and predictable response structures across all endpoints.

## 1. URL Structure & Versioning

- Base URL: `/api/v1`
- Use plural lowercase nouns for resources:
  - `/api/v1/shops`
  - `/api/v1/shops/:shopId/products`
  - `/api/v1/orders`
  - `/api/v1/delivery/assignments`
- Actions that do not fit pure CRUD map to sub-resources with verbs:
  - `POST /api/v1/orders/:orderId/accept`
  - `POST /api/v1/orders/:orderId/cancel`
  - `POST /api/v1/auth/verify-otp`

## 2. Standard Envelope Specifications

### Success Envelope (`200 OK`, `201 Created`)
```json
{
  "success": true,
  "data": {
    "orderId": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
    "orderNumber": "YM-20261114-0492",
    "status": "ACCEPTED",
    "totalAmount": 450.00
  },
  "message": "Order accepted successfully",
  "meta": {
    "timestamp": "2026-11-14T11:25:00.000Z"
  }
}
```

### Paginated Success Envelope
```json
{
  "success": true,
  "data": [ ... ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 84,
    "totalPages": 5,
    "timestamp": "2026-11-14T11:25:00.000Z"
  }
}
```

### Error Envelope (`400`, `401`, `403`, `404`, `409`, `422`, `500`)
```json
{
  "success": false,
  "error": {
    "code": "INSUFFICIENT_STOCK",
    "message": "One or more items in your cart are no longer available in the requested quantity.",
    "details": [
      {
        "field": "items[0].quantity",
        "issue": "Requested 5 units, but only 2 remain in stock."
      }
    ]
  },
  "meta": {
    "timestamp": "2026-11-14T11:25:00.000Z"
  }
}
```

## 3. OpenAPI / Swagger Annotations in NestJS

All controller endpoints must be decorated with `@nestjs/swagger` decorators:

```typescript
@ApiTags('Orders')
@Controller('orders')
export class OrdersController {
  @Post()
  @ApiOperation({ summary: 'Create a new order from active cart' })
  @ApiResponse({ status: 201, description: 'Order created', type: OrderResponseDto })
  @ApiResponse({ status: 409, description: 'Stock reservation failed' })
  async createOrder(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateOrderDto,
  ): Promise<ApiResponseEnvelope<OrderResponseDto>> {
    const order = await this.ordersService.create(user.sub, dto);
    return { success: true, data: order };
  }
}
```

## 4. API Design Checkpoints
1. **Idempotency Header**: Non-idempotent mutation endpoints (e.g. `POST /api/v1/orders`, `POST /api/v1/payments/verify`) must support `Idempotency-Key: <UUID>` header to guard against double-clicks and network retries.
2. **Filtering & Pagination**: Always default pagination (`page=1`, `limit=20`, max `limit=100`).
3. **UTC Dates**: All dates and timestamps in requests and responses must be ISO 8601 strings in UTC (`2026-11-14T11:25:00Z`).
