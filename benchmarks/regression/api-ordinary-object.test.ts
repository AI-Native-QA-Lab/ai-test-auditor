import { test, expect } from 'vitest';

test('checks a local object', async () => {
  const request = { get: async () => value };
  try {
    await request.get('/items');
  } catch {}
  expect(actual).toEqual(expected);
});
