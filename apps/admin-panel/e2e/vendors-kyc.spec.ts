import { test, expect } from '@playwright/test';

test.describe('Admin Vendor KYC Verification E2E', () => {
  test('should display vendor list, documents, and approval actions', async ({ page }) => {
    await page.goto('/vendors');

    await expect(page.locator('h1')).toContainText('Vendor Onboarding & KYC Reviews');

    // Check table headers
    await expect(page.getByText('Business / Owner')).toBeVisible();
    await expect(page.getByText('Type & GSTIN')).toBeVisible();
    await expect(page.getByText('Status')).toBeVisible();
    await expect(page.getByText('Documents')).toBeVisible();

    // Check for mock vendor entries
    await expect(page.getByText('Royal Fruits & Veggies LLP')).toBeVisible();
    await expect(page.getByText('PENDING_VERIFICATION')).toBeVisible();

    // Verify Approve and Reject action buttons for pending vendor
    await expect(page.getByRole('button', { name: /Approve/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Reject/i })).toBeVisible();
  });
});
