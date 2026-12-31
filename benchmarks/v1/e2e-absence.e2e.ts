import { test } from '@playwright/test';

test('navigates without an assertion', async ({ page }) => {
  await page.goto('/');
});
