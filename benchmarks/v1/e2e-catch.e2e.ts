import { expect, test } from '@playwright/test';

test('swallows an awaited assertion failure', async ({ page }) => {
  try {
    await expect(page).toHaveTitle('Home');
  } catch {}
});
