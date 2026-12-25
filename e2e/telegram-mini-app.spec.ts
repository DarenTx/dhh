import { expect, test } from '@playwright/test';

// Outside Telegram there is no initData, so the Mini App must show the
// open-in-Telegram screen and never any house data.
test('mini app without Telegram launch data shows no data', async ({ page }) => {
  await page.goto('/tg/');
  await expect(page.getByText('Open this in Telegram')).toBeVisible();
  await expect(page.getByText('Owed to family')).toHaveCount(0);
});

// With stubbed Telegram launch data and stubbed Supabase responses:
// Home shows a latest-activity feed (not just LLC notes), and the Owed tab
// shows per-person totals that expand to the breakdown on tap.
test('home feed and collapsible owed breakdown', async ({ page }) => {
  await page.route('https://telegram.org/js/telegram-web-app.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `window.Telegram={WebApp:{ready(){},expand(){},initData:'stub',initDataUnsafe:{}}};`,
    }),
  );
  const rows: Record<string, unknown> = {
    properties: [
      { id: 'p1', address_line1: '512 S 3rd St', city: 'Yukon', is_active: true },
      { id: 'p2', address_line1: '907 S 2nd St', city: 'Yukon', is_active: true },
    ],
    leases: [
      { id: 'l1', property_id: 'p2', monthly_rent: 1050, end_date: '2027-06-30', status: 'active' },
    ],
    lease_tenants: [{ lease_id: 'l1', tenants: { first_name: 'Test', last_name: 'Tenant' } }],
    monthly_statements: [
      {
        property_id: 'p2',
        period_start: '2026-12-01',
        total_income: 1050,
        management_fee: 63,
        total_expenses: 0,
        disbursement: 987,
        created_at: '2026-12-20T12:00:00Z',
      },
      {
        property_id: 'p1',
        period_start: '2026-12-01',
        total_income: 0,
        management_fee: 0,
        total_expenses: 177,
        disbursement: -177,
        created_at: '2026-12-20T12:00:00Z',
      },
    ],
    expenses: [
      {
        id: 'e1',
        date: '2026-12-22',
        amount: 908,
        title: 'Property taxes 2026 — 524 S 3rd',
        description:
          'Canadian County Treasurer — paid separately because 524 had not been deeded to the LLC (still in Pete Dahl name; lawyer correcting).',
        property_id: 'p1',
        created_by: 'u-daren',
        reimbursed_at: null,
        created_at: '2026-12-22T12:00:00Z',
      },
      {
        id: 'e2',
        date: '2026-12-21',
        amount: 45,
        title: 'HVAC filters — 907 S 2nd',
        description: 'Filters (via Telegram)',
        property_id: 'p2',
        created_by: 'u-kindra',
        reimbursed_at: '2026-12-22',
        created_at: '2026-12-21T12:00:00Z',
      },
    ],
    notes: [
      {
        property_id: null,
        content: 'Property taxes are paid.',
        created_at: '2026-12-22T16:51:00Z',
      },
      {
        property_id: 'p1',
        content: 'Kitchen faucet is leaking.',
        created_at: '2026-12-23T12:00:00Z',
      },
    ],
    user_roles: [
      { user_id: 'u-daren', first_name: 'Daren', email: 'd@example.com' },
      { user_id: 'u-kindra', first_name: 'Kindra', email: 'k@example.com' },
    ],
    inbox_items: [
      {
        id: 'i1',
        title: 'Unfiled invoice',
        detail: 'Needs a house',
        kind: 'document',
        property_id: null,
        created_at: '2026-12-24T12:00:00Z',
      },
    ],
  };
  await page.route('**/functions/v1/telegram-auth', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ access_token: 'stub', display_name: 'Daren', role: 'admin' }),
    }),
  );
  await page.route('**/rest/v1/**', (route) => {
    const table = new URL(route.request().url()).pathname.split('/').pop() ?? '';
    return route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify(rows[table] ?? []),
    });
  });

  await page.goto('/tg/');
  // Home: glance cards explain themselves (who/why) and are tappable.
  await expect(page.getByText('December disbursement')).toBeVisible();
  await expect(page.getByText('from Momentum · 2 houses', { exact: true })).toBeVisible();
  await expect(page.getByText('Vacant: 512 S 3rd St')).toBeVisible();
  await expect(page.getByText('to Daren · 1 item')).toBeVisible();
  await expect(page.getByText('inbox items waiting for a decision')).toBeVisible();
  // Disbursement card taps through to Money at that month.
  await page.getByRole('button', { name: /December disbursement/ }).click();
  await expect(page.getByText('Monthly numbers')).toBeVisible();
  await expect(page.locator('select')).toHaveValue('2026-12');
  // Money: disbursed is the hero stat, income/fees/expenses are stat
  // blocks, and the per-house grid ends in a bold total row.
  await expect(page.locator('.hero')).toContainText('Disbursed');
  await expect(page.locator('.hero')).toContainText('$810');
  await expect(page.locator('.hero')).toContainText('from Momentum to the LLC · 2 houses');
  await expect(page.locator('.stats')).toContainText('Income');
  await expect(page.locator('.stats')).toContainText('$1,050');
  await expect(page.locator('.stats')).toContainText('Fees');
  await expect(page.locator('.stats')).toContainText('$63');
  await expect(page.locator('.stats')).toContainText('Expenses');
  await expect(page.locator('.stats')).toContainText('$177');
  await expect(page.locator('tfoot')).toContainText('Total · 2 houses');
  await expect(page.locator('tfoot')).toContainText('$1,050');
  await expect(page.locator('tfoot')).toContainText('$810');
  await page.getByRole('button', { name: /Home/ }).click();
  // Occupied card taps through to Houses.
  await page.getByRole('button', { name: /Occupied/ }).click();
  await expect(page.getByText('Test Tenant')).toBeVisible();
  // House detail: expenses first, then statements, notes at the bottom.
  await page.getByRole('button', { name: /907 S 2nd St/ }).click();
  await expect(page.locator('.card .label')).toHaveText([
    '🧾 Recent expenses',
    '💵 Statement history',
    '📝 Notes',
  ]);
  await page.getByRole('button', { name: /All houses/ }).click();
  await page.getByRole('button', { name: /Home/ }).click();
  // Needs-attention card taps through to the inbox list.
  await page.getByRole('button', { name: /Needs attention/ }).click();
  await expect(page.getByText('Unfiled invoice')).toBeVisible();
  await expect(page.getByText(/open the Inbox on the website/)).toBeVisible();
  await page.getByRole('button', { name: /Home/ }).last().click();
  // Owed card taps through to the Owed tab.
  await page.getByRole('button', { name: /Owed to family/ }).click();
  await expect(page.getByText(/tap a name for the breakdown/)).toBeVisible();
  await page.getByRole('button', { name: /Home/ }).click();

  // Home: glance cards plus a mixed latest-activity feed.
  await expect(page.getByText('Latest activity')).toBeVisible();
  await expect(page.getByText('Kitchen faucet is leaking.')).toBeVisible();
  await expect(page.getByText('Property taxes are paid.')).toBeVisible();
  await expect(page.getByText('Unfiled invoice')).toBeVisible();
  await expect(page.getByText(/statements in/)).toBeVisible();
  // Feed shows the short title and 'settled', not the audit trail.
  await expect(page.getByText(/HVAC filters — 907 S 2nd/)).toBeVisible();
  await expect(page.getByText(/settled/)).toBeVisible();
  await expect(page.getByText(/Canadian County Treasurer/)).toHaveCount(0);
  // Tapping the feed expense expands the full description.
  await page.getByRole('button', { name: /Property taxes 2026/ }).click();
  await expect(page.getByText(/Canadian County Treasurer/)).toBeVisible();

  // Owed: totals only until a person is tapped.
  await page.getByRole('button', { name: '🤝 Owed', exact: true }).click();
  await expect(page.getByText('$908')).toBeVisible();
  await expect(page.getByText('Property taxes 2026 — 524 S 3rd')).toHaveCount(0);
  await page.getByRole('button', { name: /Daren/ }).click();
  await expect(page.getByText('Property taxes 2026 — 524 S 3rd')).toBeVisible();
  await page.getByRole('button', { name: /Daren/ }).click();
  await expect(page.getByText('Property taxes 2026 — 524 S 3rd')).toHaveCount(0);
});

// Staging redirect: Telegram may deliver startapp only as the unsigned
// tgWebAppStartParam launch parameter in the URL hash (initData had no
// start_param in the 2026-12-24 live test). The page must still bounce
// to the staging host, hash preserved, before any auth call.
test('tgWebAppStartParam=staging in hash redirects to staging', async ({ page }) => {
  await page.route('https://telegram.org/js/telegram-web-app.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `window.Telegram={WebApp:{ready(){},expand(){},initData:'stub',initDataUnsafe:{}}};`,
    }),
  );
  await page.route('https://staging.dahlheritagehomes.com/tg/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<h1>staging</h1>' }),
  );
  await page.goto('/tg/#tgWebAppData=stub&tgWebAppStartParam=staging');
  await expect(page.getByText('staging')).toBeVisible();
  // Hash is preserved across the redirect (fragments never hit the
  // network, so assert on the page URL, not the request URL).
  expect(page.url()).toContain('staging.dahlheritagehomes.com/tg/#');
  expect(page.url()).toContain('tgWebAppStartParam=staging');
});

// Statement announcement intent: when the client drops
// startapp=money-YYYY-MM on the "See the numbers" button tap,
// telegram-auth supplies start_param from the seeded intent and the
// page must land on Money at the statement month.
test('auth start_param money-YYYY-MM lands on Money at that month', async ({ page }) => {
  await page.route('https://telegram.org/js/telegram-web-app.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `window.Telegram={WebApp:{ready(){},expand(){},initData:'stub',initDataUnsafe:{}}};`,
    }),
  );
  await page.route('**/functions/v1/telegram-auth', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        access_token: 'stub',
        display_name: 'Kindra',
        role: 'manager',
        start_param: 'money-2026-11',
      }),
    }),
  );
  const statements = ['2026-12-01', '2026-11-01'].map((period_start) => ({
    property_id: 'p1',
    period_start,
    total_income: 1000,
    management_fee: 60,
    total_expenses: 0,
    disbursement: 940,
    created_at: '2026-12-20T12:00:00Z',
  }));
  await page.route('**/rest/v1/**', (route) => {
    const table = new URL(route.request().url()).pathname.split('/').pop() ?? '';
    return route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify(table === 'monthly_statements' ? statements : []),
    });
  });
  await page.goto('/tg/');
  await expect(page.getByText('Monthly numbers')).toBeVisible();
  await expect(page.locator('select')).toHaveValue('2026-11');
});

// Server-side intent fallback: when the client drops the parameter
// entirely, telegram-auth answers {redirect} and the page follows it,
// hash preserved.
test('auth redirect response bounces to staging', async ({ page }) => {
  await page.route('https://telegram.org/js/telegram-web-app.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `window.Telegram={WebApp:{ready(){},expand(){},initData:'stub',initDataUnsafe:{}}};`,
    }),
  );
  await page.route('**/functions/v1/telegram-auth', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ redirect: 'https://staging.dahlheritagehomes.com/tg/' }),
    }),
  );
  await page.route('https://staging.dahlheritagehomes.com/tg/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<h1>staging</h1>' }),
  );
  await page.goto('/tg/#tgWebAppData=stub');
  await expect(page.getByText('staging')).toBeVisible();
  expect(page.url()).toContain('staging.dahlheritagehomes.com/tg/#tgWebAppData=stub');
});
