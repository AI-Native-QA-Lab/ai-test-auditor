import { test, expect } from 'vitest';

function verifyStatus(status) {
  expect(status).toBe('ready');
}

test('checks the first status', () => verifyStatus(firstStatus));
test('checks the second status', () => verifyStatus(secondStatus));
