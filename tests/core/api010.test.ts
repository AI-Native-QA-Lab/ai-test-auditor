import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { auditPath } from '../../src/core/audit';

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
  );
});

async function api010(source: string): Promise<boolean> {
  const root = await mkdtemp(join(tmpdir(), 'ata-api010-'));
  roots.push(root);
  const path = join(root, 'example.test.ts');
  await writeFile(path, source);
  const result = await auditPath(path, 'api');
  return result.findings.some((finding) => finding.ruleId === 'API010');
}

const playwright = "import { test } from '@playwright/test';\n";

it.each([
  ['false', false],
  ['null', true],
] as const)(
  'checks nullish request reachability after %s',
  async (left, expected) => {
    expect(
      await api010(
        playwright +
          `test('x', async ({ request }) => { try { ${left} ?? await request.get('/items'); } catch {} });`,
      ),
    ).toBe(expected);
  },
);

it.each([
  ['while (false) { await request.get("/items"); }', false],
  ['for (; false;) { await request.get("/items"); }', false],
  ['for (; false; await request.get("/items")) {}', false],
  ['for (await request.get("/items"); false;) {}', true],
  ['do { await request.get("/items"); } while (false);', true],
] as const)('checks loop reachability for %s', async (body, expected) => {
  expect(
    await api010(
      playwright +
        `test('x', async ({ request }) => { try { ${body} } catch {} });`,
    ),
  ).toBe(expected);
});

it.each([
  [
    'awaited fixture',
    "test('x', async ({ request }) => { try { await request.get('/items'); } catch {} });",
    true,
  ],
  [
    'aliased fixture',
    "test('x', async ({ request: api }) => { try { return await api.post('/items'); } catch {} });",
    true,
  ],
  [
    'unknown method',
    "test('x', async ({ request }) => { try { await request.clear(); } catch {} });",
    false,
  ],
  [
    'shadowed fixture',
    "test('x', async ({ request }) => { { const request = new Map(); try { await request.get('x'); } catch {} } });",
    false,
  ],
  [
    'reassigned fixture',
    "test('x', async ({ request }) => { request = new Map(); try { await request.get('x'); } catch {} });",
    false,
  ],
  [
    'replaced fixture method',
    "test('x', async ({ request }) => { request.get = async () => 1; try { await request.get('/items'); } catch {} });",
    false,
  ],
  [
    'replaced computed fixture method',
    "test('x', async ({ request }) => { request['get'] = async () => 1; try { await request.get('/items'); } catch {} });",
    false,
  ],
  [
    'unrelated method replacement',
    "test('x', async ({ request }) => { request.post = async () => 1; try { await request.get('/items'); } catch {} });",
    true,
  ],
  [
    'method replacement after the request',
    "test('x', async ({ request }) => { try { await request.get('/items'); } catch {} request.get = async () => 1; });",
    true,
  ],
  [
    'unreachable request',
    "test('x', async ({ request }) => { try { if (false) await request.get('/items'); } catch {} });",
    false,
  ],
  [
    'request after return',
    "test('x', async ({ request }) => { try { return; await request.get('/items'); } catch {} });",
    false,
  ],
  [
    'finally overrides the catch',
    "test('x', async ({ request }) => { try { await request.get('/items'); } catch {} finally { throw new Error('failed'); } });",
    false,
  ],
  [
    'finally may override the catch',
    "test('x', async ({ request }) => { try { await request.get('/items'); } catch {} finally { if (failed) throw error; } });",
    false,
  ],
  [
    'shadowed console in catch',
    "test('x', async ({ request }) => { const console = { error(e) { throw e; } }; try { await request.get('/items'); } catch (e) { console.error(e); } });",
    false,
  ],
  [
    'replaced console method in catch',
    "test('x', async ({ request }) => { console.error = e => { throw e; }; try { await request.get('/items'); } catch (e) { console.error(e); } });",
    false,
  ],
  [
    'unawaited request',
    "test('x', async ({ request }) => { try { request.get('/items'); } catch {} });",
    false,
  ],
  [
    'returned promise',
    "test('x', async ({ request }) => { try { return request.get('/items'); } catch {} });",
    false,
  ],
  [
    'rethrow',
    "test('x', async ({ request }) => { try { await request.get('/items'); } catch (error) { throw error; } });",
    false,
  ],
  [
    'console only',
    "test('x', async ({ request }) => { try { await request.get('/items'); } catch (error) { console.error(error); } });",
    true,
  ],
  [
    'nested async function',
    "test('x', async ({ request }) => { try { void (async () => { await request.get('/items'); })(); } catch {} });",
    false,
  ],
] as const)('checks API010 for %s', async (_name, source, expected) => {
  expect(await api010(playwright + source)).toBe(expected);
});

it('recognizes an imported axios client and rejects an ordinary request object', async () => {
  const prefix = "import { test } from 'vitest';\nimport axios from 'axios';\n";
  expect(
    await api010(
      prefix +
        "test('x', async () => { try { await axios.get('/items'); } catch {} });",
    ),
  ).toBe(true);
  expect(
    await api010(
      prefix +
        "test('x', async () => { const request = new Map(); try { await request.get('x'); } catch {} });",
    ),
  ).toBe(false);
  expect(
    await api010(
      prefix +
        "test('x', async () => { axios.get = async () => 1; try { await axios.get('/items'); } catch {} });",
    ),
  ).toBe(false);
});

it('uses the registration import to identify a Playwright request fixture', async () => {
  const mixed =
    "import { expect } from '@playwright/test';\nimport { test as unit } from 'vitest';\n";
  expect(
    await api010(
      mixed +
        "unit('x', async ({ request }) => { try { await request.get('/'); } catch {} });",
    ),
  ).toBe(false);
  expect(
    await api010(
      "import { expect } from 'vitest';\nimport { test as journey } from '@playwright/test';\n" +
        "journey('x', async ({ request }) => { try { await request.get('/'); } catch {} });",
    ),
  ).toBe(true);
});
