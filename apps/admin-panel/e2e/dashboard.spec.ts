import { test, expect } from '@playwright/test';
import { authenticateAdminContext, MOCK_ADMIN_USER } from './auth-helper';

test.describe('Super Admin Auth & Dashboard E2E', () => {
  test('should redirect unauthenticated visitor to /login and allow sign-in', async ({ page }) => {
    await page.route('**/api/v1/admin/auth/login', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: {
          'Set-Cookie': 'ym_admin_access=e2e.jwt.token; Path=/; HttpOnly; SameSite=Lax',
        },
        body: JSON.stringify({
          success: true,
          data: { user: MOCK_ADMIN_USER },
        }),
      });
    });

    await page.route('**/api/v1/admin/auth/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { user: MOCK_ADMIN_USER } }),
      });
    });
    await page.route('**/api/v1/admin/dashboard', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            kpi: {
              totalGmvRupees: 0,
              todayGmvRupees: 0,
              totalOrders: 0,
              todayOrders: 0,
              totalUsers: 0,
              customersCount: 0,
              vendorsCount: 0,
              pendingVendorsCount: 0,
              deliveryPartnersCount: 0,
              onlineDriversCount: 0,
              totalShops: 0,
              openShopsCount: 0,
              totalSubscriptionRevenue: 0,
            },
            recentOrders: [],
            recentAuditLogs: [],
          },
        }),
      });
    });

    await page.goto('/');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.locator('h1')).toContainText('YourMart Admin Console');

    await page.fill('#admin-email', 'admin@yourmart.com');
    await page.fill('#admin-password', 'Admin@YourMart2026!');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL('/');
  });

  test('should load executive dashboard and verify KPI metric cards', async ({ context, page }) => {
    await authenticateAdminContext(context, page);

    await page.route('**/api/v1/admin/dashboard', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            kpi: {
              totalGmvRupees: 184500,
              todayGmvRupees: 28400,
              totalOrders: 1420,
              todayOrders: 128,
              totalUsers: 840,
              customersCount: 750,
              vendorsCount: 65,
              pendingVendorsCount: 4,
              deliveryPartnersCount: 25,
              onlineDriversCount: 14,
              totalShops: 58,
              openShopsCount: 42,
              totalSubscriptionRevenue: 48900,
            },
            recentOrders: [
              {
                id: 'ord-1',
                orderNumber: 'YM-2026-9812',
                totalAmount: 450,
                status: 'OUT_FOR_DELIVERY',
                createdAt: new Date().toISOString(),
                shop: { name: 'Fresh Greens Superstore' },
                user: { name: 'Priya Sharma', phone: '+919876543210' },
              },
            ],
            recentAuditLogs: [
              {
                id: 'log-1',
                action: 'VENDOR_APPROVED',
                entityType: 'VENDOR',
                createdAt: new Date().toISOString(),
                actor: { name: 'YourMart Super Admin', email: 'admin@yourmart.com' },
              },
            ],
          },
        }),
      });
    });

    await page.goto('/');

    await expect(page.locator('h1')).toContainText('Platform Operations Console');
    await expect(page.getByText('Backend Services Healthy')).toBeVisible();
    await expect(page.getByText('Gross Merchandise Value')).toBeVisible();
    await expect(page.getByText('Total Orders')).toBeVisible();
    await expect(page.getByText('Active Shops')).toBeVisible();
    await expect(page.getByText('Subscription Revenue')).toBeVisible();
    await expect(page.getByText('Live Order Stream')).toBeVisible();
    await expect(page.getByText('Platform Audit Trail')).toBeVisible();
    await expect(page.getByText('YM-2026-9812')).toBeVisible();
  });

  test('should navigate to Vendors & KYC page via sidebar', async ({ context, page }) => {
    await authenticateAdminContext(context, page);
    await page.route('**/api/v1/admin/dashboard', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            kpi: {
              totalGmvRupees: 0,
              todayGmvRupees: 0,
              totalOrders: 0,
              todayOrders: 0,
              totalUsers: 0,
              customersCount: 0,
              vendorsCount: 0,
              pendingVendorsCount: 0,
              deliveryPartnersCount: 0,
              onlineDriversCount: 0,
              totalShops: 0,
              openShopsCount: 0,
              totalSubscriptionRevenue: 0,
            },
            recentOrders: [],
            recentAuditLogs: [],
          },
        }),
      });
    });
    await page.route('**/api/v1/admin/vendors*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { items: [], meta: { total: 0 } } }),
      });
    });

    await page.goto('/');
    await page.click('text=Vendors & KYC');

    await expect(page).toHaveURL('/vendors');
    await expect(page.locator('h1')).toContainText('Vendor Onboarding & KYC Reviews');
    await expect(page.getByText('Business / Owner')).toBeVisible();
  });
});
