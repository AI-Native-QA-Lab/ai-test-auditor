import { test, expect } from 'vitest';

test('does not swallow an unreachable assertion', () => {
  try {
    if (false) expect(value).toBe(value);
  } catch {}
  expect(actual).toBe(expected);
});
