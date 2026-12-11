import { test, expect } from '@playwright/test';
import { authenticateAdminContext } from './auth-helper';

test.describe('Admin Vendor KYC Verification E2E', () => {
  test('should display vendor list, documents, and approval actions', async ({ context, page }) => {
    await authenticateAdminContext(context, page);

    await page.route('**/api/v1/admin/vendors*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: [
              {
                id: 'v-1',
                businessName: 'Royal Fruits & Veggies LLP',
                ownerName: 'Manoj Kumar',
                gstin: '29ABCDE1234F1Z5',
                pan: 'ABCDE1234F',
                verificationStatus: 'PENDING',
                createdAt: new Date().toISOString(),
                user: { phone: '+919845011223', email: 'manoj@royalfruits.com' },
                _count: { documents: 2, shops: 1 },
              },
            ],
            meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
          },
        }),
      });
    });

    await page.goto('/vendors');

    await expect(page.locator('h1')).toContainText('Vendor Onboarding & KYC Reviews');
    await expect(page.getByRole('columnheader', { name: 'Business / Owner' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Tax & PAN' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Status' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Documents' })).toBeVisible();

    await expect(page.getByText('Royal Fruits & Veggies LLP')).toBeVisible();
    await expect(page.locator('tbody').getByText('PENDING', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Approve/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Reject/i })).toBeVisible();
  });
});
