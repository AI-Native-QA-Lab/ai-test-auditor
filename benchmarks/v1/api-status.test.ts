import { expect, test } from 'vitest';

test('checks only response status', () => {
  expect(response.status).toBe(200);
});
