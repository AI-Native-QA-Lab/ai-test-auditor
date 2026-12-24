import { test, expect } from '@playwright/test';

test('uses page and request fixtures', async ({ page, request }) => {
  await request.get('/health');
  await expect(page.getByRole('status')).toHaveText('Ready');
});
