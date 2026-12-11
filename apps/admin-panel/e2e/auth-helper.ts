import type { BrowserContext, Page } from '@playwright/test';

export const MOCK_ADMIN_USER = {
  id: 'admin-uuid-1',
  email: 'admin@yourmart.com',
  name: 'YourMart Super Admin',
  phone: '+919999999999',
  role: 'ADMIN',
  subRoles: ['SUPER_ADMIN'],
  permissions: ['vendor.verify', 'payment.refund'],
};

/**
 * Sets the httpOnly-equivalent cookie in the Playwright browser context so
 * Next.js middleware allows access to protected routes, and stubs `/admin/auth/me`.
 */
export async function authenticateAdminContext(
  context: BrowserContext,
  page: Page,
  baseUrl = 'http://localhost:3000',
): Promise<void> {
  await context.addCookies([
    {
      name: 'ym_admin_access',
      value: 'e2e.mock.jwt.token',
      url: baseUrl,
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);

  await page.route('**/api/v1/admin/auth/me', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: { user: MOCK_ADMIN_USER },
      }),
    });
  });
}
