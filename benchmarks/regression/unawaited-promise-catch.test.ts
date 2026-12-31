import { test, expect } from 'vitest';

test('does not catch an unawaited matcher rejection', () => {
  try {
    expect(value).resolves.toBe(expected);
  } catch {}
  expect(actual).toBe(expected);
});
