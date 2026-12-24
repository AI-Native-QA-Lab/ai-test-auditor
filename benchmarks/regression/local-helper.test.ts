import { test, expect } from 'vitest';

test('uses a local verification helper', () => {
  function verify() {
    expect(value).toBe(value);
  }
  verify();
});
