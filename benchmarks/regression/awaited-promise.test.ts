import { test, expect } from 'vitest';

test('awaits a resolved promise callback', async () => {
  await Promise.resolve(1).then(() => expect(value).toBe(value));
});
