import { expect, test } from 'vitest';

test('passes an assertion to an unknown callback', () => {
  registerCallback(() => expect(actual).toBe(expected));
});
