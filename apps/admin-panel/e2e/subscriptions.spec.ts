import { test, expect } from '@playwright/test';
import { authenticateAdminContext } from './auth-helper';

test.describe('Admin Subscription & Billing E2E', () => {
  test('should display Starter, Growth, and Business plan tiers with pricing', async ({
    context,
    page,
  }) => {
    await authenticateAdminContext(context, page);

    await page.route('**/api/v1/subscriptions/plans', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: [
            {
              id: 'p-1',
              tier: 'STARTER',
              name: 'Starter Plan',
              description: 'For small local grocers',
              monthlyPrice: 299,
              annualPrice: 2990,
              maxShops: 1,
              maxProductsPerShop: 100,
              features: { deliveryModes: ['VENDOR_MANAGED'] },
            },
            {
              id: 'p-2',
              tier: 'GROWTH',
              name: 'Growth Plan',
              description: 'For growing merchants',
              monthlyPrice: 599,
              annualPrice: 5990,
              maxShops: 1,
              maxProductsPerShop: 500,
              features: { deliveryModes: ['VENDOR_MANAGED', 'YOURMART_MANAGED'] },
            },
            {
              id: 'p-3',
              tier: 'BUSINESS',
              name: 'Business Plan',
              description: 'Multi-shop retail chains',
              monthlyPrice: 999,
              annualPrice: 9990,
              maxShops: 5,
              maxProductsPerShop: 2000,
              features: { deliveryModes: ['VENDOR_MANAGED', 'YOURMART_MANAGED'] },
            },
          ],
        }),
      });
    });

    await page.goto('/subscriptions');

    await expect(page.locator('h1')).toContainText('Vendor Subscriptions & Monetization');
    await expect(page.getByText('Starter Plan')).toBeVisible();
    await expect(page.getByText('Growth Plan')).toBeVisible();
    await expect(page.getByText('Business Plan')).toBeVisible();
    await expect(page.getByText('₹299')).toBeVisible();
    await expect(page.getByText('₹599')).toBeVisible();
    await expect(page.getByText('₹999')).toBeVisible();
    await expect(page.getByRole('button', { name: /Grant Complimentary/i })).toBeVisible();
  });
});
