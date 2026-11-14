import { test, expect } from '@playwright/test';

test.describe('Super Admin Dashboard E2E', () => {
  test('should load executive dashboard and verify KPI metric cards', async ({ page }) => {
    await page.goto('/');

    // Check title and system health badge
    await expect(page.locator('h1')).toContainText('Platform Operations Console');
    await expect(page.getByText('Backend Services Healthy')).toBeVisible();

    // Verify 4 primary KPI cards
    await expect(page.getByText('Gross Merchandise Value')).toBeVisible();
    await expect(page.getByText('Total Orders')).toBeVisible();
    await expect(page.getByText('Active Shops')).toBeVisible();
    await expect(page.getByText('Subscription Revenue')).toBeVisible();

    // Verify live order stream and audit trail containers
    await expect(page.getByText('Live Order Stream')).toBeVisible();
    await expect(page.getByText('Platform Audit Trail')).toBeVisible();
  });

  test('should navigate to Vendors & KYC page via sidebar', async ({ page }) => {
    await page.goto('/');
    await page.click('text=Vendors & KYC');

    await expect(page).toHaveURL('/vendors');
    await expect(page.locator('h1')).toContainText('Vendor Onboarding & KYC Reviews');
    await expect(page.getByText('Business / Owner')).toBeVisible();
  });
});
