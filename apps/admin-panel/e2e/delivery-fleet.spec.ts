import { test, expect } from '@playwright/test';
import { authenticateAdminContext } from './auth-helper';

test.describe('Admin Delivery Fleet E2E', () => {
  test('should list delivery partners and allow KYC approval', async ({ context, page }) => {
    await authenticateAdminContext(context, page);

    await page.route('**/api/v1/admin/delivery/partners', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: [
            {
              id: 'dp-1',
              vehicleType: 'BIKE',
              isOnline: true,
              isVerified: true,
              user: { name: 'Karthik Raja', phone: '+919741088990' },
            },
            {
              id: 'dp-2',
              vehicleType: 'SCOOTER',
              isOnline: false,
              isVerified: false,
              user: { name: 'Deepak Gowda', phone: '+919741011224' },
            },
          ],
        }),
      });
    });

    await page.goto('/delivery');

    await expect(page.locator('h1')).toContainText('Delivery Fleet Management');
    await expect(page.getByRole('columnheader', { name: 'Driver Name & Contact' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Vehicle Type' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Online Status' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'KYC Verification' })).toBeVisible();
    await expect(page.getByText('Karthik Raja')).toBeVisible();
    await expect(page.getByText('BIKE')).toBeVisible();
    await expect(page.locator('tbody').getByText('Online', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Approve KYC/i })).toBeVisible();
  });
});
