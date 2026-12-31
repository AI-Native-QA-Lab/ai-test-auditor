import { expect, test } from '@playwright/test';

test('checks only the page URL', async ({ page }) => {
  await expect(page).toHaveURL('/');
});
