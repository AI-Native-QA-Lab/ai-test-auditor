import { test, expect } from '@playwright/test';

test('uses a structural selector through a locator alias', async ({ page }) => {
  const submit = page.locator('.submit-button');
  await submit.click();
  await expect(page.getByRole('status')).toHaveText('Ready');
});
