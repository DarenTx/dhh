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

  test('vacant house card shows days and headline vacancy cost', async ({ page }) => {
    const isoDaysAgo = (days: number) => {
      const d = new Date();
      d.setDate(d.getDate() - days);
      return d.toISOString().slice(0, 10);
    };
    // Lease ended 32 days ago -> vacant 32 days inclusive, rent $1,150.
    // Lost rent ~$1,210 + $177 statement + $345 owner costs = ~$1,732.
    const property = {
      id: 'prop-512',
      address_line1: '512 S 3rd St',
      city: 'Yukon',
      state: 'OK',
      zip: '73099',
      year_built: 1960,
      square_footage: 1000,
      bedrooms: 3,
      bathrooms: 1,
      cover_photo_url: null,
      is_active: true,
      created_by: null,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    };
    const lease = {
      id: 'lease-512',
      property_id: 'prop-512',
      start_date: isoDaysAgo(400),
      end_date: isoDaysAgo(32),
      monthly_rent: 1150,
      security_deposit: 1150,
      document_url: null,
      status: 'inactive',
      is_active: false,
      created_by: null,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    };
    const expenses = [
      {
        id: 'exp-1',
        date: isoDaysAgo(3),
        amount: 300,
        description: 'Turn repairs',
        irs_category_id: 10,
        subcategory_id: 'sub-1',
        property_id: 'prop-512',
        miles: null,
        mileage_rate: null,
        status: 'approved',
        reimbursed_at: null,
        reimbursed_via: null,
        is_active: true,
        created_by: null,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        irs_expense_categories: { id: 10, name: 'Repairs' },
        expense_subcategories: null,
        properties: { id: 'prop-512', address_line1: '512 S 3rd St' },
      },
      {
        id: 'exp-2',
        date: isoDaysAgo(2),
        amount: 45,
        description: 'Travel to house',
        irs_category_id: 2,
        subcategory_id: 'sub-2',
        property_id: 'prop-512',
        miles: null,
        mileage_rate: null,
        status: 'approved',
        reimbursed_at: null,
        reimbursed_via: null,
        is_active: true,
        created_by: null,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        irs_expense_categories: { id: 2, name: 'Auto and travel' },
        expense_subcategories: null,
        properties: { id: 'prop-512', address_line1: '512 S 3rd St' },
      },
    ];
    const statements = [
      {
        id: 'stmt-1',
        property_id: 'prop-512',
        period_start: isoDaysAgo(10),
        rent_collected: 0,
        other_income: 0,
        total_income: 0,
        management_fee: 0,
        other_expenses: 177,
        total_expenses: 177,
        disbursement: -177,
        source: 'test',
        source_detail: null,
        line_items: {},
        is_active: true,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      },
    ];

    const json = (body: unknown) => ({
      status: 200,
      contentType: 'application/json',
      headers: { 'Content-Range': '0-0/1' },
      body: JSON.stringify(body),
    });
    await page.route('**/rest/v1/properties**', (route) => {
      const single = (route.request().headers()['accept'] ?? '').includes('vnd.pgrst.object');
      return route.fulfill(json(single ? property : [property]));
    });
    await page.route('**/rest/v1/leases**', (route) => {
      // Occupancy query filters status=active server-side; emulate it.
      const activeOnly = route.request().url().includes('status=eq.active');
      return route.fulfill(json(activeOnly ? [] : [lease]));
    });
    await page.route('**/rest/v1/expenses**', (route) => route.fulfill(json(expenses)));
    await page.route('**/rest/v1/monthly_statements**', (route) => route.fulfill(json(statements)));

    await page.goto('/');
    await expect(page.getByText('512 S 3rd St', { exact: true })).toBeVisible();
    await expect(page.getByText(/32 days vacant · ~\$1,732 lost so far/)).toBeVisible();

    // House detail shows the full breakdown.
    await page.goto('/properties/prop-512');
    await expect(page.getByText(/32 days vacant · ~\$1,732 lost so far/)).toBeVisible();
    await expect(page.getByText(/Estimated lost rent/)).toBeVisible();
    await expect(page.getByText(/Momentum statement charges/)).toBeVisible();
    await expect(page.getByText(/Turn \/ re-lease costs/)).toBeVisible();
  });
});
