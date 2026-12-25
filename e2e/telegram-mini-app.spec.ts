import { expect, test } from '@playwright/test';

// Outside Telegram there is no initData, so the Mini App must show the
// open-in-Telegram screen and never any house data.
test('mini app without Telegram launch data shows no data', async ({ page }) => {
  await page.goto('/tg/');
  await expect(page.getByText('Open this in Telegram')).toBeVisible();
  await expect(page.getByText('Owed to family')).toHaveCount(0);
});
