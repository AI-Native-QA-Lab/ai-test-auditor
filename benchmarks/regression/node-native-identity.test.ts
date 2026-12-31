import { test } from 'node:test';
import assert from 'node:assert/strict';

test('compares a value with itself', () => {
  assert.strictEqual(value, value);
});
