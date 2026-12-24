import { test, expect } from 'vitest';

function verifyLiteral() {
  expect(1).toBe(1);
}

test('checks the first literal', () => verifyLiteral());
test('checks the second literal', () => verifyLiteral());
