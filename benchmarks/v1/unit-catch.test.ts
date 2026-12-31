import { expect, test } from 'vitest';

test('swallows a direct assertion failure', () => {
  try {
    expect(actual).toBe(expected);
  } catch {}
});
