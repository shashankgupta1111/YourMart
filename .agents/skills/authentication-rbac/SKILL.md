---
name: authentication-rbac
description: Authentication flows, OTP login, JWT access tokens, rotating refresh tokens, and Role-Based Access Control (RBAC) across YourMart. Use when implementing auth endpoints, guards, decorators, permissions, session management, or role policies.
---

# Authentication & RBAC Architecture for YourMart

YourMart secures four distinct client types (`CUSTOMER`, `VENDOR`, `DELIVERY_PARTNER`, `ADMIN`) using stateless JWT access tokens backed by rotating refresh tokens in PostgreSQL and Redis.

## 1. Authentication Lifecycle

```text
Client (Mobile / Admin)                       NestJS Backend Auth Module
   │                                                     │
   ├─── 1. POST /auth/request-otp (phone) ──────────────>│ Generates 6-digit OTP, saves in Redis (5m TTL)
   │<── 2. OTP Sent via SMS Gateway ─────────────────────┤
   │                                                     │
   ├─── 3. POST /auth/verify-otp (phone, otp) ──────────>│ Verifies OTP, checks user record
   │<── 4. 200 OK + { accessToken, refreshToken, user } ─┤ Issues JWT (15m) + stores Refresh Token in DB
   │                                                     │
   ├─── 5. Authenticated Request (Bearer <token>) ──────>│ JwtAuthGuard validates token signature & claims
   │                                                     │
   ├─── 6. POST /auth/refresh (refreshToken) ───────────>│ Invalidates old refresh token, rotates new pair
   │<── 7. 200 OK + { newAccessToken, newRefreshToken } ─┤
```

## 2. JWT Payload & Role Types

```typescript
export enum Role {
  CUSTOMER = 'CUSTOMER',
  VENDOR = 'VENDOR',
  DELIVERY_PARTNER = 'DELIVERY_PARTNER',
  ADMIN = 'ADMIN',
}

export interface JwtPayload {
  sub: string;             // User ID (UUID)
  phone: string;           // Mobile number
  role: Role;              // Primary role
  vendorId?: string;       // Present if role is VENDOR
  partnerId?: string;      // Present if role is DELIVERY_PARTNER
  permissions?: string[];  // Granular Admin permissions
  iat?: number;
  exp?: number;
}
```

## 3. NestJS Guard Implementation

### Role Guard with Metadata Reflection
```typescript
import { SetMetadata, Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) {
      return true; // No specific role required
    }

    const { user } = context.switchToHttp().getRequest();
    if (!user || !requiredRoles.includes(user.role)) {
      throw new ForbiddenException('You do not possess the required permissions for this action.');
    }

    return true;
  }
}
```

## 4. Tenant & Resource Isolation Guardrails
1. **Vendor Scoping**: A vendor user must only access shops and products where `vendor_id == user.vendorId`. Never rely on client-supplied `vendorId` in request bodies without validating against `request.user.vendorId`.
2. **Delivery Driver Scoping**: A delivery partner can only fetch order details and customer delivery address if the order is currently assigned to `request.user.partnerId`.
3. **Admin Hierarchy**: Admins can have granular permissions (e.g. `KYC_APPROVER`, `FINANCE_ADMIN`, `SUPER_ADMIN`). Check permission strings for sensitive admin routes.
4. **Token Revocation**: On password/credential reset or account suspension, invalidate all active refresh tokens in the database and flush the user's auth cache in Redis.
