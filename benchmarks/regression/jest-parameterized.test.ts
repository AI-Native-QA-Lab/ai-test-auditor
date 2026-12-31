import { test, expect } from '@jest/globals';

test.each([1, 2])('compares %s with itself', (value) => {
  expect(value).toBe(value);
});
