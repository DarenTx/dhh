import { test, expect } from '@playwright/test';

const SUPABASE_PROJECT_REF = 'vmzmwdqnnnojzrjpdlnj';

/**
 * Property detail smoke tests: a past (sold) house must show its full history. Session is a fake JWT in localStorage; all Supabase REST calls are
 * stubbed to empty lists so nothing touches the live database.
 */
test.describe('Property detail page (past house)', () => {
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

    // Stub data: 1002 Elm, sold/inactive, with history in every table.
    const property = {
      id: 'prop-elm',
      address_line1: '1002 Elm',
      city: 'Yukon',
      state: 'OK',
      zip: '73099',
      year_built: 1950,
      square_footage: 812,
      bedrooms: 2,
      bathrooms: 1,
      cover_photo_url: null,
      is_active: false,
      created_by: null,
      created_at: '2026-04-25T00:00:00Z',
      updated_at: '2026-12-19T00:00:00Z',
    };
    const tables: Record<string, unknown> = {
      properties: property,
      leases: [
        {
          id: 'lease-elm',
          property_id: 'prop-elm',
          start_date: '2026-03-01',
          end_date: null,
          monthly_rent: 900,
          security_deposit: 900,
          document_url: null,
          status: 'inactive',
          is_active: false,
          created_by: null,
          created_at: '2026-03-01T00:00:00Z',
          updated_at: '2026-12-22T00:00:00Z',
        },
      ],
      notes: [
        {
          id: 'note-elm',
          property_id: 'prop-elm',
          tenant_id: null,
          lease_id: null,
          content: 'Insurance cancelled retroactive to Oct 5, 2026; refund expected.',
          is_active: true,
          created_by: null,
          created_by_email: null,
          created_at: '2026-12-22T16:50:00Z',
          updated_at: '2026-12-22T16:50:00Z',
        },
      ],
      documents: [
        {
          id: 'doc-elm',
          property_id: 'prop-elm',
          title: 'Quiet Title Motion',
          description: null,
          storage_path: 'x/y.pdf',
          is_active: true,
          created_by: null,
          created_at: '2026-11-02T00:00:00Z',
          updated_at: '2026-11-02T00:00:00Z',
          property: { address_line1: '1002 Elm' },
        },
      ],
      expenses: [
        {
          id: 'exp-elm',
          property_id: 'prop-elm',
          date: '2026-09-15',
          amount: 1889.13,
          description: 'Legal fees for cloud title',
          status: 'approved',
          is_active: true,
          irs_expense_categories: { name: 'Legal and other professional fees' },
          properties: { address_line1: '1002 Elm' },
        },
      ],
    };
    await page.route('**/rest/v1/**', (route) => {
      const table = new URL(route.request().url()).pathname.split('/').pop() ?? '';
      const data = tables[table] ?? [];
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Content-Range': '0-0/1' },
        body: JSON.stringify(data),
      });
    });

    await page.goto('/properties/prop-elm');
  });

  test('shows past-house badge and history sections without tabs', async ({ page }) => {
    await expect(page.getByRole('heading', { name: '1002 Elm' })).toBeVisible();
    await expect(page.getByText('Past house · sold/inactive').first()).toBeVisible();
    await expect(page.getByText(/Insurance cancelled retroactive/).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: /Renters & leases/ })).toBeVisible();
    await expect(page.getByText('Earlier leases')).toBeVisible();
    await expect(page.getByRole('heading', { name: /Money/ })).toBeVisible();
    await expect(page.getByText(/Legal fees for cloud title/).first()).toBeVisible();
    await expect(page.getByText('Quiet Title Motion').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: /House facts & value/ })).toBeVisible();
    await expect(page.getByText('Details & editing')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Start new tenancy/ })).toHaveCount(0);
  });
});
