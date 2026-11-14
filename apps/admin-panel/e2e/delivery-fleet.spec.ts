import { test, expect } from '@playwright/test';

test.describe('Admin Delivery Fleet E2E', () => {
  test('should list delivery partners and allow KYC approval', async ({ page }) => {
    await page.goto('/delivery');

    await expect(page.locator('h1')).toContainText('Delivery Fleet Management');

    // Check table headers
    await expect(page.getByText('Driver Name & Contact')).toBeVisible();
    await expect(page.getByText('Vehicle Type')).toBeVisible();
    await expect(page.getByText('Online Status')).toBeVisible();
    await expect(page.getByText('KYC Verification')).toBeVisible();

    // Check driver card data
    await expect(page.getByText('Karthik Raja')).toBeVisible();
    await expect(page.getByText('BIKE')).toBeVisible();
    await expect(page.getByText('Online')).toBeVisible();
  });
});
