import { test, expect, Page } from '@playwright/test';

const SUPABASE_PROJECT_REF = 'vmzmwdqnnnojzrjpdlnj';

/**
 * Inbox filing UI with mocked Supabase (the capture backend tables may
 * not exist in the live DB yet — nothing here touches it). Session is
 * a fake manager JWT in localStorage, same pattern as expenses.spec.
 */
async function setupManagerSession(page: Page) {
  await page.addInitScript((projectRef: string) => {
    const toBase64Url = (str: string) =>
      btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
    const header = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload = toBase64Url(
      JSON.stringify({
        sub: 'manager-user-id',
        aud: 'authenticated',
        exp: 9999999999,
        iat: 1700000000,
        role: 'authenticated',
        email: 'manager@dahlheritagehomes.com',
        app_metadata: { role: 'manager', is_active: true },
      }),
    );
    const mockUser = {
      id: 'manager-user-id',
      aud: 'authenticated',
      role: 'authenticated',
      email: 'manager@dahlheritagehomes.com',
      email_confirmed_at: '2024-01-01T00:00:00.000Z',
      created_at: '2024-01-01T00:00:00.000Z',
      updated_at: '2024-01-01T00:00:00.000Z',
      app_metadata: { role: 'manager', is_active: true },
      user_metadata: {},
    };
    localStorage.setItem(
      `sb-${projectRef}-auth-token`,
      JSON.stringify({
        access_token: `${header}.${payload}.signature`,
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: 9999999999,
        refresh_token: 'mock-refresh-token',
        user: mockUser,
      }),
    );
  }, SUPABASE_PROJECT_REF);

  await page.route('**/auth/v1/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'manager-user-id',
        aud: 'authenticated',
        email: 'manager@dahlheritagehomes.com',
        app_metadata: { role: 'manager', is_active: true },
      }),
    }),
  );
}

interface Captured {
  documentInserts: Record<string, unknown>[];
  inboxUpdates: Record<string, unknown>[];
  settingUpdates: Record<string, unknown>[];
  blocklistUpdates: Record<string, unknown>[];
  storageMoves: Record<string, unknown>[];
  storageRemoves: unknown[];
}

async function mockInboxData(page: Page): Promise<Captured> {
  const captured: Captured = {
    documentInserts: [],
    inboxUpdates: [],
    settingUpdates: [],
    blocklistUpdates: [],
    storageMoves: [],
    storageRemoves: [],
  };
  const json = (body: unknown) => ({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });

  // Catch-all first; specific routes registered later win.
  await page.route('**/rest/v1/**', (route) => route.fulfill(json([])));

  await page.route('**/rest/v1/inbox_items**', (route) => {
    if (route.request().method() === 'PATCH') {
      captured.inboxUpdates.push(route.request().postDataJSON());
      return route.fulfill(json([]));
    }
    return route.fulfill(
      json([
        {
          id: 'item-1',
          kind: 'document',
          title: 'Water bill',
          detail: null,
          property_id: 'prop-1',
          status: 'open',
          created_at: '2026-12-20T12:00:00Z',
          resolved_at: null,
          payload: {
            kind: 'utility_bill',
            title: 'Water bill — 410 N Mustang Rd',
            summary: 'March water bill, $84.12.',
            confidence: 0.92,
            property_id: 'prop-1',
            property_address: '410 N Mustang Rd',
            scope: 'house',
            storage_path: 'unfiled/abc-water.pdf',
            bucket: 'documents',
            content_type: 'application/pdf',
            original_name: 'water.pdf',
            sha256: 'deadbeef',
            from: 'mgmt@okcmomentum.com',
            subject: 'March bills',
          },
        },
        {
          id: 'item-2',
          kind: 'document',
          title: 'Fence photo',
          detail: null,
          property_id: null,
          status: 'open',
          created_at: '2026-12-20T11:00:00Z',
          resolved_at: null,
          payload: {
            kind: 'photo',
            title: 'Fence repair photo',
            summary: 'Photo of the repaired fence.',
            confidence: 0.4,
            property_id: null,
            property_address: null,
            scope: null,
            storage_path: 'unfiled/fence.png',
            bucket: 'documents',
            content_type: 'image/png',
            original_name: 'fence.png',
            sha256: 'cafef00d',
            error: 'Could not match this photo to a house.',
            from: 'mgmt@okcmomentum.com',
            subject: 'Fence',
          },
        },
      ]),
    );
  });

  await page.route('**/rest/v1/properties**', (route) =>
    route.fulfill(
      json([
        { id: 'prop-1', address_line1: '410 N Mustang Rd' },
        { id: 'prop-2', address_line1: '512 S 3rd St' },
      ]),
    ),
  );

  await page.route('**/rest/v1/capture_settings**', (route) => {
    if (route.request().method() === 'PATCH') {
      captured.settingUpdates.push(route.request().postDataJSON());
      return route.fulfill(json([{ key: 'document_auto_file' }]));
    }
    return route.fulfill(json({ value: false }));
  });

  await page.route('**/rest/v1/documents**', (route) => {
    if (route.request().method() === 'POST') {
      captured.documentInserts.push(route.request().postDataJSON());
      return route.fulfill(json({ id: 'doc-1' }));
    }
    return route.fulfill(json([]));
  });

  await page.route('**/rest/v1/attachment_hashes**', (route) => {
    if (route.request().method() === 'PATCH') {
      captured.blocklistUpdates.push(route.request().postDataJSON());
      return route.fulfill(json([{ sha256: 'cafef00d' }]));
    }
    return route.fulfill(json([]));
  });

  await page.route('**/storage/v1/**', (route) => {
    const url = route.request().url();
    if (url.includes('/object/sign/')) {
      return route.fulfill(json({ signedURL: '/object/sign/documents/x?token=mock' }));
    }
    if (url.includes('/object/move')) {
      captured.storageMoves.push(route.request().postDataJSON());
      return route.fulfill(json({ message: 'Successfully moved' }));
    }
    if (route.request().method() === 'DELETE') {
      captured.storageRemoves.push(route.request().postDataJSON());
      return route.fulfill(json([]));
    }
    return route.fulfill(json({}));
  });

  return captured;
}

test.describe('Inbox page', () => {
  test.beforeEach(async ({ page }) => {
    await setupManagerSession(page);
  });

  test('lists queued documents with guess, confidence, and preview actions', async ({ page }) => {
    await mockInboxData(page);
    await page.goto('/inbox');

    await expect(page.locator('h1')).toContainText('Inbox');
    await expect(page.getByText('Water bill — 410 N Mustang Rd')).toBeVisible();
    await expect(page.getByText('March water bill, $84.12.')).toBeVisible();
    await expect(page.getByText('92% confident')).toBeVisible();
    await expect(page.getByText(/Our best guess:/)).toBeVisible();
    await expect(page.getByRole('button', { name: /File to 410 N Mustang Rd/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Open file/ })).toBeVisible();

    // Image item: inline thumbnail plus the automatic-reading error state.
    await expect(page.getByText('Fence repair photo')).toBeVisible();
    await expect(page.locator('img.thumb')).toBeVisible();
    await expect(page.getByText(/couldn't read this one automatically/i)).toBeVisible();
  });

  test('files to the guessed house in one tap', async ({ page }) => {
    const captured = await mockInboxData(page);
    await page.goto('/inbox');

    await page.getByRole('button', { name: /File to 410 N Mustang Rd/ }).click();

    await expect(page.getByText('Filed to 410 N Mustang Rd.')).toBeVisible();
    await expect(page.getByText('Water bill — 410 N Mustang Rd')).toHaveCount(0);
    expect(captured.documentInserts).toHaveLength(1);
    expect(captured.documentInserts[0]).toMatchObject({
      title: 'Water bill — 410 N Mustang Rd',
      property_id: 'prop-1',
      storage_path: 'unfiled/abc-water.pdf',
      sha256: 'deadbeef',
    });
    expect(captured.storageMoves[0]).toMatchObject({
      bucketId: 'documents',
      sourceKey: 'unfiled/abc-water.pdf',
      destinationKey: 'houses/prop-1/abc-water.pdf',
    });
    expect(captured.inboxUpdates[0]).toMatchObject({ status: 'resolved' });
  });

  test('dismiss with always-ignore blocklists and deletes the file', async ({ page }) => {
    const captured = await mockInboxData(page);
    await page.goto('/inbox');

    const fenceCard = page.locator('app-card', { hasText: 'Fence repair photo' });
    await fenceCard.getByRole('button', { name: /Dismiss/ }).click();
    await page.getByLabel(/Always ignore this file/).check();
    await page
      .locator('app-confirm-dialog')
      .getByRole('button', { name: 'Dismiss', exact: true })
      .click();

    await expect(page.getByText(/always be ignored/)).toBeVisible();
    await expect(page.getByText('Fence repair photo')).toHaveCount(0);
    expect(captured.blocklistUpdates[0]).toMatchObject({ blocklisted: true });
    expect(captured.storageRemoves).toHaveLength(1);
    expect(captured.inboxUpdates[0]).toMatchObject({ status: 'dismissed' });
  });

  test('auto-file toggle reads and updates capture_settings', async ({ page }) => {
    const captured = await mockInboxData(page);
    await page.goto('/inbox');

    const toggle = page.getByLabel(/Auto-file documents/);
    await expect(toggle).toBeVisible();
    await expect(toggle).not.toBeChecked();
    await expect(page.getByText(/queues here for approval/)).toBeVisible();

    await toggle.check();
    await expect(page.getByText(/Auto-file is on/)).toBeVisible();
    expect(captured.settingUpdates[0]).toMatchObject({ value: true });
  });

  test('empty state when nothing is queued', async ({ page }) => {
    await page.route('**/rest/v1/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
    );
    await page.route('**/rest/v1/capture_settings**', (route) =>
      route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'PGRST205', message: 'capture_settings not found' }),
      }),
    );
    await page.goto('/inbox');

    await expect(page.getByText('All caught up')).toBeVisible();
    // Toggle hides gracefully while the backend table is missing.
    await expect(page.getByLabel(/Auto-file documents/)).toHaveCount(0);
  });
});
