import { it, expect } from 'vitest';

it.skipIf(condition)('compares independent values', () => {
  expect(actual).toEqual(expected);
});
