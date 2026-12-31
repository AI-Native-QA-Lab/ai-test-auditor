import { test } from '@playwright/test';

test('catches an awaited fixture request', async ({ request }) => {
  try {
    await request.get('/items');
  } catch {}
});
