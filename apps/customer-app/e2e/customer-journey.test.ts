import { by, element, expect, device } from 'detox';

describe('Customer Journey E2E Test Flow', () => {
  beforeAll(async () => {
    await device.launchApp({ newInstance: true });
  });

  beforeEach(async () => {
    await device.reloadReactNative();
  });

  it('should render Home screen with location picker and nearby stores', async () => {
    await expect(element(by.text('DELIVERING TO'))).toBeVisible();
    await expect(element(by.text('Indiranagar, Bangalore ▾'))).toBeVisible();
    await expect(element(by.text('Hyperlocal Fast Delivery'))).toBeVisible();
    await expect(element(by.text('Fresh Greens Superstore'))).toBeVisible();
  });

  it('should navigate to store catalogue and add product to isolated cart', async () => {
    // Tap on the store card
    await element(by.text('Fresh Greens Superstore')).tap();

    // Verify store catalogue header
    await expect(element(by.text('Fresh Greens Superstore'))).toBeVisible();
    await expect(element(by.text('Organic Alphonso Mango (1 kg)'))).toBeVisible();

    // Tap "ADD +" on first item
    await element(by.text('ADD +')).atIndex(0).tap();

    // Verify floating bottom cart bar appears
    await expect(element(by.text('1 ITEMS ADDED'))).toBeVisible();
    await expect(element(by.text('View Cart →'))).toBeVisible();
  });

  it('should view basket and proceed to checkout with delivery PIN', async () => {
    // Add item and view basket
    await element(by.text('Fresh Greens Superstore')).tap();
    await element(by.text('ADD +')).atIndex(0).tap();
    await element(by.text('View Cart →')).tap();

    // Verify single-shop cart isolation badge
    await expect(element(by.text('✓ Single-shop isolated cart active'))).toBeVisible();
    await expect(element(by.text('Bill Summary'))).toBeVisible();

    // Proceed to Pay
    await element(by.text('Proceed to Pay →')).tap();

    // Verify checkout address and payment methods
    await expect(element(by.text('📍 Delivery Address'))).toBeVisible();
    await expect(element(by.text('UPI / Cards / NetBanking'))).toBeVisible();

    // Tap Place Order
    await element(by.text('Place Order →')).tap();

    // Verify order tracking screen and 6-digit delivery confirmation PIN
    await expect(element(by.text('DELIVERY CONFIRMATION PIN'))).toBeVisible();
    await expect(element(by.text('482910'))).toBeVisible();
    await expect(element(by.text('Order Placed'))).toBeVisible();
  });
});
