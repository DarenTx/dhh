import { test, expect, Page } from '@playwright/test';

const SUPABASE_PROJECT_REF = 'vmzmwdqnnnojzrjpdlnj';

/** Fake admin session + stubbed Supabase REST, same pattern as home.spec.ts. */
async function stubSession(page: Page): Promise<void> {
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
  await page.route('**/rest/v1/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Content-Range': '0-0/0' },
      body: JSON.stringify([]),
    }),
  );
}

test.describe('Ask page on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test.beforeEach(async ({ page }) => {
    await stubSession(page);
  });

  test('example question chips wrap inside the viewport', async ({ page }) => {
    await page.goto('/ask');
    const chips = page.locator('.ideas button[data-variant="chip"]');
    await expect(chips.first()).toBeVisible();
    const count = await chips.count();
    expect(count).toBeGreaterThan(5);

    for (let i = 0; i < count; i++) {
      const box = await chips.nth(i).boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    }

    // The longest example must wrap to more than one line, not clip.
    const longChip = chips.filter({ hasText: 'How much did we collect in total in 2026' });
    const longBox = await longChip.boundingBox();
    expect(longBox!.height).toBeGreaterThan(44);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('question inputs look like inputs on Ask and dashboard', async ({ page }) => {
    await page.goto('/ask');
    const composer = page.locator('.composer textarea');
    await expect(composer).toHaveClass(/dhh-input/);
    const composerStyle = await composer.evaluate((el) => {
      const s = getComputedStyle(el);
      return { background: s.backgroundColor, borderColor: s.borderTopColor };
    });
    expect(composerStyle.background).toBe('rgb(255, 255, 255)');
    expect(composerStyle.borderColor).toBe('rgb(143, 174, 151)'); // --input-border

    await page.goto('/dashboard');
    const dashboardAsk = page.locator('.ask textarea');
    await expect(dashboardAsk).toHaveClass(/dhh-input/);
    const dashboardStyle = await dashboardAsk.evaluate((el) => {
      const s = getComputedStyle(el);
      return { background: s.backgroundColor, borderColor: s.borderTopColor };
    });
    expect(dashboardStyle.background).toBe('rgb(255, 255, 255)');
    expect(dashboardStyle.borderColor).toBe('rgb(143, 174, 151)');
  });
});
