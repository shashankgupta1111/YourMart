---
name: typescript-expert
description: Advanced TypeScript patterns, strict type safety, discriminated unions, generic utilities, and zero-any policy across the YourMart monorepo. Use when writing complex types, refactoring interfaces, sharing types between apps and backend, or resolving type errors.
---

# TypeScript Engineering Standards for YourMart

Every package and application in YourMart operates under strict TypeScript compiler settings. High type fidelity prevents runtime errors and acts as living documentation.

## 1. Strict Compiler Configuration

`tsconfig.base.json` must be inherited by all monorepo projects:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noImplicitAny": true,
    "strictNullChecks": true,
    "strictFunctionTypes": true,
    "strictBindCallApply": true,
    "strictPropertyInitialization": true,
    "noImplicitThis": true,
    "alwaysStrict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "forceConsistentCasingInFileNames": true,
    "skipLibCheck": true
  }
}
```

## 2. Shared Types (`packages/shared-types`)

All universal entities, enums, and API contracts live in `packages/shared-types`:

### Order State Discriminated Union
```typescript
export enum OrderStatus {
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  PREPARING = 'PREPARING',
  READY_FOR_PICKUP = 'READY_FOR_PICKUP',
  ASSIGNED = 'ASSIGNED',
  PICKED_UP = 'PICKED_UP',
  OUT_FOR_DELIVERY = 'OUT_FOR_DELIVERY',
  DELIVERED = 'DELIVERED',
  CANCELLED = 'CANCELLED',
  REJECTED = 'REJECTED',
}

export enum DeliveryMode {
  VENDOR_MANAGED = 'VENDOR_MANAGED',
  YOURMART_MANAGED = 'YOURMART_MANAGED',
}

// Discriminated union for order fulfillment state
export type OrderFulfillment =
  | { mode: DeliveryMode.VENDOR_MANAGED; staffName?: string; contactPhone?: string }
  | { mode: DeliveryMode.YOURMART_MANAGED; partnerId: string; liveCoordinates?: { lat: number; lng: number } };
```

## 3. Best Practices & Prohibitions

1. **Zero `any`**:
   - `any` is banned in lint rules (`@typescript-eslint/no-explicit-any: "error"`).
   - Use `unknown` for unchecked data and narrow it via Zod schemas or type guards.
2. **Type Assertions (`as Type`)**:
   - Avoid `as SpecificType` whenever possible. Use runtime type guards (`is`) or schema parsing (`schema.parse()`).
   - Never use non-null assertions (`!`) unless immediately preceded by an invariant check.
3. **Immutability**:
   - Prefer `readonly` for array and object parameters in pure utility functions to prevent accidental mutation.
4. **Branded Types for IDs**:
   ```typescript
   export type UserId = string & { readonly __brand: unique symbol };
   export type ShopId = string & { readonly __brand: unique symbol };
   export type OrderId = string & { readonly __brand: unique symbol };
   ```
