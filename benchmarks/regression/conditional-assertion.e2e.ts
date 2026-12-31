import { test, expect } from '@playwright/test';

test('checks an optional title and the URL', async ({ page }) => {
  if (ready) await expect(page).toHaveTitle('Home');
  await expect(page).toHaveURL('/');
});
