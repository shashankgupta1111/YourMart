---
name: detox-e2e-testing
description: End-to-end (E2E) automated mobile testing with Detox for Customer, Vendor, and Delivery partner React Native applications in YourMart. Use when writing mobile UI tests, testing checkout flows on simulators, or verifying critical user workflows across iOS and Android.
---

# Detox Mobile E2E Testing for YourMart

Detox provides grey-box automated E2E testing for React Native mobile apps, running on real simulators and Android emulators.

## 1. Test Architecture

Each mobile app maintains an `e2e/` directory:

```text
apps/customer-app/
├── e2e/
│   ├── .detoxrc.js            # Detox configuration (simulators & emulators)
│   ├── jest.config.js         # Jest runner configuration for Detox
│   ├── init.ts                # Setup and teardown hooks
│   ├── helpers/
│   │   ├── auth.helper.ts     # Automated login & OTP bypass for test env
│   │   └── navigation.helper.ts
│   └── flows/
│       ├── browse-and-cart.e2e.ts
│       ├── checkout-order.e2e.ts
│       └── order-tracking.e2e.ts
```

## 2. Customer Checkout E2E Test Example

```typescript
import { device, element, by, expect } from 'detox';

describe('Customer Checkout Flow', () => {
  beforeAll(async () => {
    await device.launchApp({ newInstance: true });
  });

  beforeEach(async () => {
    await device.reloadReactNative();
  });

  it('should find nearby shop, add product to cart, and reach checkout screen', async () => {
    // 1. Select mock delivery address
    await element(by.id('address-pill-home')).tap();

    // 2. Tap on first shop card in discovery feed
    await waitFor(element(by.id('shop-card-kirana-store')))
      .toBeVisible()
      .withTimeout(5000);
    await element(by.id('shop-card-kirana-store')).tap();

    // 3. Add item to cart
    await waitFor(element(by.id('product-add-btn-item-1')))
      .toBeVisible()
      .withTimeout(3000);
    await element(by.id('product-add-btn-item-1')).tap();

    // 4. Verify floating cart bar appears with correct total
    await expect(element(by.id('floating-cart-bar'))).toBeVisible();
    await element(by.id('floating-cart-view-btn')).tap();

    // 5. Checkout screen verification
    await expect(element(by.text('Order Summary'))).toBeVisible();
    await expect(element(by.id('checkout-place-order-btn'))).toBeVisible();
  });
});
```

## 3. Best Practices
1. **Use `testID` Props**: Always query elements using `testID` (e.g. `testID="checkout-place-order-btn"`), never brittle text matching that breaks on localization or copy tweaks.
2. **Synchronization**: Detox automatically synchronizes with React Native timers and network requests. For custom animations, avoid infinite loops while running tests.
3. **Mock Auth in Test Mode**: In test builds, allow a predetermined test phone number (`+919999999999`) and OTP (`123456`) to avoid SMS gateway costs and latency.
