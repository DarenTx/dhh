import { test, expect } from '@playwright/test';

const SUPABASE_PROJECT_REF = 'vmzmwdqnnnojzrjpdlnj';

/**
 * Documents page: a record whose file never reached storage shows the
 * pending badge and Attach file action, and attaching posts the file to
 * the complete-document-upload function. Session is a fake JWT in
 * localStorage; all Supabase calls are stubbed.
 */
test.describe('Documents page pending file', () => {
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

    // Playwright runs route handlers in reverse registration order, so
    // the catch-all must be registered before the specific stubs.
    await page.route('**/rest/v1/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Content-Range': '0-0/0' },
        body: JSON.stringify([]),
      }),
    );

    let attached = false;
    await page.route('**/functions/v1/complete-document-upload**', (route) => {
      attached = true;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, document_id: 'doc-pending' }),
      });
    });

    await page.route('**/rest/v1/documents**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Content-Range': '0-0/1' },
        body: JSON.stringify([
          {
            id: 'doc-pending',
            title: 'Momentum Invoice #52226 — Make-ready, 503 S 3rd St',
            description: attached
              ? 'Make-ready invoice.'
              : 'Make-ready invoice. NOTE: PDF file upload to storage is pending — upload it to complete filing.',
            property_id: null,
            property: null,
            storage_path: 'documents/doc-pending/invoice.pdf',
            sha256: 'abc123',
            uploaded_by: 'admin-user-id',
            created_at: '2026-12-24T00:00:00Z',
            updated_at: '2026-12-24T00:00:00Z',
            is_active: true,
          },
        ]),
      }),
    );

    await page.goto('/documents');
  });

  test('shows the pending badge and Attach file action', async ({ page }) => {
    await expect(page.getByText('File pending')).toBeVisible();
    await expect(page.getByRole('button', { name: /Attach file/ })).toBeVisible();
  });

  test('attaching a file posts it and clears the pending state', async ({ page }) => {
    const uploadRequest = page.waitForRequest('**/functions/v1/complete-document-upload**');
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: /Attach file/ }).click(),
    ]);
    await chooser.setFiles({
      name: 'invoice.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.7 fake'),
    });
    const request = await uploadRequest;
    expect(request.method()).toBe('POST');
    expect(request.postData() ?? '').toContain('doc-pending');
    await expect(page.getByText('File pending')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Attach file/ })).toHaveCount(0);
  });
});
