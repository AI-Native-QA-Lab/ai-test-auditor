import { expect, test } from 'vitest';

test('catches an operation with uncertain failure evidence', () => {
  try {
    performAction();
  } catch {}
  expect(actual).toBe(expected);
});
