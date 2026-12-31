import { expect, test } from '@playwright/test';

test('checks only element visibility', async ({ page }) => {
  await expect(page.getByRole('status')).toBeVisible();
});
