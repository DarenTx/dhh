import { test, expect } from '@playwright/test';

const SUPABASE_PROJECT_REF = 'vmzmwdqnnnojzrjpdlnj';

/**
 * Home (dashboard) smoke tests. The original spec tested the Angular CLI
 * scaffold page ("Angular PWA" build steps), which no longer exists.
 * Session is a fake JWT in localStorage; all Supabase REST calls are
 * stubbed to empty lists so nothing touches the live database.
 */
test.describe('Home page', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript((projectRef: string) => {
      const toBase64Url = (str: string) =>
        btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
      const header = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
      const payload = toBase64Url(
        JSON.stringify({
          sub: 'admin-user-id',
          aud: 'authenticated',
          exp: 9999999999,
          iat: 1700000000,
          role: 'authenticated',
          email: 'admin@dahlheritagehomes.com',
          app_metadata: { role: 'admin', is_active: true },
        }),
      );
      const mockUser = {
        id: 'admin-user-id',
        aud: 'authenticated',
        role: 'authenticated',
        email: 'admin@dahlheritagehomes.com',
        email_confirmed_at: '2024-01-01T00:00:00.000Z',
        created_at: '2024-01-01T00:00:00.000Z',
        updated_at: '2024-01-01T00:00:00.000Z',
        app_metadata: { role: 'admin', is_active: true },
        user_metadata: {},
      };
      localStorage.setItem(
        `sb-${projectRef}-auth-token`,
        JSON.stringify({
          access_token: `${header}.${payload}.fake-signature`,
          token_type: 'bearer',
          expires_in: 3600,
          expires_at: 9999999999,
          refresh_token: 'fake-refresh-token',
          user: mockUser,
        }),
      );
    }, SUPABASE_PROJECT_REF);

    await page.route('**/auth/v1/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'admin-user-id',
          aud: 'authenticated',
          role: 'authenticated',
          email: 'admin@dahlheritagehomes.com',
          app_metadata: { role: 'admin', is_active: true },
        }),
      }),
    );

    // Stub every data table to empty; dashboard must render without live data.
    await page.route('**/rest/v1/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Content-Range': '0-0/0' },
        body: JSON.stringify([]),
      }),
    );

    await page.goto('/');
  });

  test('redirects / to the dashboard', async ({ page }) => {
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test('shows a greeting heading', async ({ page }) => {
    await expect(page.locator('h1')).toHaveText(/Good (morning|afternoon|evening)/);
  });

  test('page title is Home', async ({ page }) => {
    await expect(page).toHaveTitle(/Home/);
  });

  test('shows the houses-at-a-glance section', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Our houses at a glance' })).toBeVisible();
  });

  test('should have a web app manifest link (PWA)', async ({ page }) => {
    const manifestLink = page.locator('link[rel="manifest"]');
    await expect(manifestLink).toHaveAttribute('href', 'manifest.webmanifest');
  });
});
