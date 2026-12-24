import { test, expect } from '@playwright/test';

const SUPABASE_PROJECT_REF = 'vmzmwdqnnnojzrjpdlnj';

/**
 * LLC notes page smoke tests. Session is a fake JWT in localStorage; all Supabase REST calls are
 * stubbed to empty lists so nothing touches the live database.
 */
test.describe('LLC notes page', () => {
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

    // Playwright runs route handlers in reverse registration order, so the
    // catch-all must be registered before the specific notes stub.
    await page.route('**/rest/v1/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Content-Range': '0-0/0' },
        body: JSON.stringify([]),
      }),
    );

    // Stub data: one LLC note, everything else empty.
    await page.route('**/rest/v1/notes**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Content-Range': '0-0/1' },
        body: JSON.stringify([
          {
            id: 'note-1',
            property_id: null,
            tenant_id: null,
            lease_id: null,
            content: 'Property taxes are paid (via Telegram, Kindra Nelson)',
            is_active: true,
            created_by: null,
            created_by_email: null,
            created_at: '2026-12-22T16:51:00Z',
            updated_at: '2026-12-22T16:51:00Z',
          },
        ]),
      }),
    );
    await page.goto('/llc-notes');
  });

  test('shows the LLC notes heading and the filed note', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'LLC notes' })).toBeVisible();
    await expect(page.getByText(/Property taxes are paid/)).toBeVisible();
  });

  test('offers adding an LLC note and searching', async ({ page }) => {
    await expect(page.getByRole('button', { name: /Add LLC note/ })).toBeVisible();
    await page.getByLabel('Search LLC notes').fill('insurance');
    await expect(page.getByText('No notes match that search')).toBeVisible();
  });

  test('Home shows the LLC notes section', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'LLC notes' })).toBeVisible();
    await expect(page.getByRole('link', { name: /View all LLC notes/ })).toBeVisible();
  });
});
