import { test, expect, Page } from '@playwright/test';

const SUPABASE_PROJECT_REF = 'vmzmwdqnnnojzrjpdlnj';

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
        access_token: `${header}.${payload}.mocksig`,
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

async function mockExpensesData(page: Page) {
  await page.route('**/rest/v1/user_roles**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          user_id: 'manager-user-id',
          email: 'manager@dahlheritagehomes.com',
          first_name: 'Test',
          last_name: 'Manager',
          avatar_url: null,
          role: 'manager',
          is_active: true,
          created_at: '2026-01-01T00:00:00Z',
        },
      ]),
    }),
  );
  await page.route('**/rest/v1/bank_accounts**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  );
  await page.route('**/rest/v1/bank_transactions**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  );
  await page.route('**/rest/v1/expenses**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          id: 'exp-1',
          date: '2026-04-15',
          amount: 250.0,
          description: 'HVAC filter replacement',
          irs_category_id: 3,
          subcategory_id: 'sub-1',
          property_id: null,
          status: 'approved',
          is_active: true,
          created_by: 'manager-user-id',
          created_at: '2026-04-15T10:00:00Z',
          updated_at: '2026-04-15T10:00:00Z',
          irs_expense_categories: { id: 3, name: 'Cleaning and maintenance' },
          expense_subcategories: { id: 'sub-1', name: 'HVAC maintenance' },
          properties: null,
        },
        {
          id: 'exp-2',
          date: '2026-04-10',
          amount: 85.5,
          description: 'Lawn care service',
          irs_category_id: 3,
          subcategory_id: 'sub-2',
          property_id: 'prop-1',
          status: 'pending',
          is_active: true,
          created_by: 'manager-user-id',
          created_at: '2026-04-10T09:00:00Z',
          updated_at: '2026-04-10T09:00:00Z',
          irs_expense_categories: { id: 3, name: 'Cleaning and maintenance' },
          expense_subcategories: { id: 'sub-2', name: 'Landscaping / lawn care' },
          properties: { id: 'prop-1', address_line1: '123 Main St' },
        },
      ]),
    }),
  );
}

/** The expense form is a wizard: receipt upload first, details on step 2.
 *  Stub storage + AI extraction to fail fast, which still advances to step 2. */
async function openExpenseDetailsStep(page: Page) {
  await page.route('**/storage/v1/**', (route) =>
    route.fulfill({ status: 400, contentType: 'application/json', body: '{}' }),
  );
  await page.route('**/functions/v1/**', (route) =>
    route.fulfill({ status: 400, contentType: 'application/json', body: '{}' }),
  );
  await page.getByRole('button', { name: /log expense/i }).click();
  await page.locator('app-expense-form input[type="file"]').setInputFiles({
    name: 'receipt.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=',
      'base64',
    ),
  });
  await page.getByRole('button', { name: /next: review expense details/i }).click();
}

test.describe('Expenses page', () => {
  test.beforeEach(async ({ page }) => {
    await setupManagerSession(page);
    await mockExpensesData(page);
    await page.goto('/expenses');
  });

  test('page title is set', async ({ page }) => {
    await expect(page).toHaveTitle(/Money/);
  });

  test('displays the Money heading', async ({ page }) => {
    await expect(page.locator('h1')).toContainText('Money');
  });

  test('shows the Log expense button for managers', async ({ page }) => {
    await expect(page.getByRole('button', { name: /log expense/i })).toBeVisible();
  });

  test('renders expense rows', async ({ page }) => {
    await expect(page.getByText('HVAC filter replacement')).toBeVisible();
    await expect(page.getByText('Lawn care service')).toBeVisible();
  });

  test('shows approved total for the year', async ({ page }) => {
    await expect(page.getByText(/approved/i).first()).toBeVisible();
  });

  test('shows owed badge (honor system, no approval queue)', async ({ page }) => {
    await expect(page.locator('app-badge[data-variant="warn"]').first()).toBeVisible();
    await expect(page.getByText(/pending/i)).toHaveCount(0);
  });
});

test.describe('Expense form', () => {
  test.beforeEach(async ({ page }) => {
    await setupManagerSession(page);
    await mockExpensesData(page);
    await page.route('**/rest/v1/irs_expense_categories**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 3, name: 'Cleaning and maintenance' },
          { id: 10, name: 'Repairs' },
        ]),
      }),
    );
    await page.route('**/rest/v1/expense_subcategories**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 'sub-1', irs_category_id: 3, name: 'HVAC maintenance' },
          { id: 'sub-2', irs_category_id: 3, name: 'Landscaping / lawn care' },
        ]),
      }),
    );
    await page.route('**/rest/v1/properties**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: 'prop-1', address_line1: '123 Main St' }]),
      }),
    );
    await page.goto('/expenses');
  });

  test('opens the expense form when Log expense is clicked', async ({ page }) => {
    await page.getByRole('button', { name: /log expense/i }).click();
    await expect(page.locator('app-expense-form')).toBeAttached();
  });

  test('expense form has a date field', async ({ page }) => {
    await openExpenseDetailsStep(page);
    await expect(page.locator('#date')).toBeVisible();
  });

  test('expense form has an amount field', async ({ page }) => {
    await openExpenseDetailsStep(page);
    await expect(page.locator('#amount')).toBeVisible();
  });

  test('expense form has a description field', async ({ page }) => {
    await openExpenseDetailsStep(page);
    await expect(page.locator('#description')).toBeVisible();
  });
});

test.describe('Expense auth guard', () => {
  test('redirects view_only users accessing /expenses', async ({ page }) => {
    await page.addInitScript((projectRef: string) => {
      const toBase64Url = (str: string) =>
        btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
      const header = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
      const payload = toBase64Url(
        JSON.stringify({
          sub: 'view-only-id',
          aud: 'authenticated',
          exp: 9999999999,
          iat: 1700000000,
          role: 'authenticated',
          email: 'viewer@dahlheritagehomes.com',
          app_metadata: { role: 'view_only', is_active: true },
        }),
      );
      const mockUser = {
        id: 'view-only-id',
        aud: 'authenticated',
        role: 'authenticated',
        email: 'viewer@dahlheritagehomes.com',
        email_confirmed_at: '2024-01-01T00:00:00.000Z',
        created_at: '2024-01-01T00:00:00.000Z',
        updated_at: '2024-01-01T00:00:00.000Z',
        app_metadata: { role: 'view_only', is_active: true },
        user_metadata: {},
      };
      localStorage.setItem(
        `sb-${projectRef}-auth-token`,
        JSON.stringify({
          access_token: `${header}.${payload}.mocksig`,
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
          id: 'view-only-id',
          aud: 'authenticated',
          email: 'viewer@dahlheritagehomes.com',
          app_metadata: { role: 'view_only', is_active: true },
        }),
      }),
    );

    await page.goto('/expenses');
    await expect(page).not.toHaveURL(/\/expenses/);
  });
});

test.describe('Mileage and hours log', () => {
  test.beforeEach(async ({ page }) => {
    await setupManagerSession(page);
    await mockExpensesData(page);
    await page.route('**/rest/v1/guaranteed_payments**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
    );
    await page.route('**/rest/v1/properties**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: 'prop-1', address_line1: '512 S 3rd St' }]),
      }),
    );
    await page.goto('/expenses');
  });

  test('shows the Log mileage button for managers', async ({ page }) => {
    await expect(page.getByRole('button', { name: /log mileage/i })).toBeVisible();
  });

  test('shows the Log hours button for managers', async ({ page }) => {
    await expect(page.getByRole('button', { name: /log hours/i })).toBeVisible();
  });

  test('Log hours opens the hours form with the rate shown', async ({ page }) => {
    await page.getByRole('button', { name: /log hours/i }).click();
    await expect(page.locator('app-guaranteed-payment-form')).toBeAttached();
    await expect(page.getByText(/Rate: \$50\.00\/hour/)).toBeVisible();
  });

  test('mileage form previews IRS rate and amount, no receipt step', async ({ page }) => {
    await page.getByRole('button', { name: /log mileage/i }).click();
    await expect(page.locator('app-mileage-form')).toBeAttached();
    await page.locator('#mileage_date').fill('2026-12-20');
    await page.locator('#miles').fill('400');
    await expect(page.getByText(/IRS rate: 76¢\/mile/)).toBeVisible();
    await expect(page.getByText(/\$304\.00/)).toBeVisible();
    // Earlier 2026 rate applies to a first-half date.
    await page.locator('#mileage_date').fill('2026-03-01');
    await page.locator('#mileage_date').dispatchEvent('input');
    await expect(page.getByText(/IRS rate: 72\.5¢\/mile/)).toBeVisible();
    await expect(page.getByText(/\$290\.00/)).toBeVisible();
  });
});
