import { expect, test } from '@playwright/test';

test('uses a literal timeout', async ({ page }) => {
  await page.waitForTimeout(10);
  await expect(page).toHaveTitle('Home');
});
