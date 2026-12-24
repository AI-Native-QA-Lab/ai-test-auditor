import { expect, test } from '@playwright/test';

test('passes an assertion to an unknown callback', async ({ page }) => {
  registerCallback(() => expect(page).toHaveTitle('Home'));
});
