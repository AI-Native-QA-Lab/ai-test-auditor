import { test } from 'vitest';
import { assertReady } from './helpers';

test('calls an imported assertion-like helper', () => {
  assertReady(value);
});
