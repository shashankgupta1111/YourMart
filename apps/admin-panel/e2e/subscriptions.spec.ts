import { test, expect } from '@playwright/test';

test.describe('Admin Subscription & Billing E2E', () => {
  test('should display Starter, Growth, and Business plan tiers with pricing', async ({ page }) => {
    await page.goto('/subscriptions');

    await expect(page.locator('h1')).toContainText('Vendor Subscriptions & Monetization');

    // Check plan tier titles
    await expect(page.getByText('Starter Plan')).toBeVisible();
    await expect(page.getByText('Growth Plan')).toBeVisible();
    await expect(page.getByText('Business Plan')).toBeVisible();

    // Check pricing
    await expect(page.getByText('₹299')).toBeVisible();
    await expect(page.getByText('₹599')).toBeVisible();
    await expect(page.getByText('₹999')).toBeVisible();

    // Check Grant Complimentary button
    await expect(page.getByRole('button', { name: /Grant Complimentary/i })).toBeVisible();
  });
});
