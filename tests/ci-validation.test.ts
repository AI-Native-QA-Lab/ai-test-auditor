import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';

it('runs the source-only benchmark in the Node 20 CI validation path', async () => {
  const workflow = await readFile('.github/workflows/ci.yml', 'utf8');
  expect(workflow).toContain('node-version: 20');
  expect(workflow).toContain('run: npm run benchmark');
  expect(workflow).toContain('Expected benchmark audit to exit 1');
});
