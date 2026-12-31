import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import {
  mkdtemp,
  mkdir,
  realpath,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { afterEach, expect, it } from 'vitest';
import { runCli } from '../../src/cli';

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
  );
});

async function fixture(source: string) {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'ata-v2-')));
  roots.push(root);
  const file = join(root, 'suite.test.ts');
  await writeFile(file, source);
  return { root, file };
}

async function cli(args: string[]) {
  let stdout = '';
  let stderr = '';
  const code = await runCli(args, {
    stdout: (text) => {
      stdout += text;
    },
    stderr: (text) => {
      stderr += text;
    },
  });
  return { code, stdout, stderr };
}

function expectedId(path: string, offset: number) {
  return createHash('sha256')
    .update(path + '\0' + offset)
    .digest('hex');
}

it('identifies each registration and its shared evidence in opt-in v2', async () => {
  const source = [
    "import { test, expect, describe } from 'vitest';",
    '// 🧪 UTF-16 offsets',
    'function shared() { expect(1).toBe(1); }',
    'function named() { shared(); }',
    "describe('suite', () => {",
    "  test('dup', () => { shared(); }); test('dup', named);",
    "  test.each([1, 2])('param %s', () => { shared(); });",
    '});',
  ].join('\n');
  const { root, file } = await fixture(source);
  const result = await cli([
    'review',
    file,
    '--type',
    'unit',
    '--format',
    'json',
    '--schema-version',
    '2',
    '--identity-root',
    root,
  ]);
  expect(result.code, result.stderr).toBe(1);
  const audit = JSON.parse(result.stdout);
  const first = source.indexOf("test('dup'");
  const second = source.lastIndexOf("test('dup'");
  const third = source.indexOf('test.each');
  expect(audit.schemaVersion).toBe('2');
  expect(audit.scope).toMatchObject({
    version: '1',
    discoveredFiles: 1,
    selectedFiles: 1,
  });
  expect(
    audit.tests.map(
      (test: { registrationOffset: number }) => test.registrationOffset,
    ),
  ).toEqual([first, second, third]);
  expect(audit.tests.map((test: { testId: string }) => test.testId)).toEqual(
    [first, second, third].map((offset) => expectedId('suite.test.ts', offset)),
  );
  expect(audit.tests.map((test: { name: string }) => test.name)).toEqual([
    'suite > dup',
    'suite > dup',
    'suite > param %s',
  ]);
  expect(
    audit.tests.map((test: { callbackOffset: number }) => test.callbackOffset),
  ).toEqual([
    source.indexOf('() =>', first),
    source.indexOf('function named'),
    source.indexOf('() =>', third),
  ]);
  expect(
    audit.tests.every(
      (test: { relativeFilePath: string }) =>
        test.relativeFilePath === 'suite.test.ts',
    ),
  ).toBe(true);
  expect(
    audit.findings.map(
      (finding: { ruleId: string; testId: string; evidenceOffset: number }) => [
        finding.ruleId,
        finding.testId,
        finding.evidenceOffset,
      ],
    ),
  ).toEqual(
    [first, second, third].map((offset) => [
      'UT002',
      expectedId('suite.test.ts', offset),
      source.indexOf('expect(1)'),
    ]),
  );
  expect(audit.summary).toMatchObject({
    total: 3,
    fake: 3,
    fakeTestRatio: 100,
    trustScore: 25,
  });
  const again = await cli([
    'review',
    file,
    '--type',
    'unit',
    '--format',
    'json',
    '--schema-version',
    '2',
    '--identity-root',
    root,
  ]);
  expect(JSON.parse(again.stdout)).toEqual(audit);
});

it('requires a real directory root and rejects sources outside it, including symlinks', async () => {
  const { root, file } = await fixture(
    "test('x', () => { expect(1).toBe(1); });",
  );
  const inside = join(root, 'inside');
  await mkdir(inside);
  const alias = join(inside, 'alias.test.ts');
  await symlink(file, alias);
  for (const args of [
    ['--schema-version', '2'],
    ['--schema-version', '2', '--identity-root', file],
    ['--schema-version', '2', '--identity-root', inside],
  ]) {
    const result = await cli(['review', file, '--format', 'json', ...args]);
    expect(result.code).toBe(2);
  }
  const escaped = await cli([
    'review',
    alias,
    '--format',
    'json',
    '--schema-version',
    '2',
    '--identity-root',
    inside,
  ]);
  expect(escaped.code).toBe(2);
  expect(escaped.stderr).toMatch(/root|outside/i);
});

it('keeps the default v1 review free of identity fields', async () => {
  const { file } = await fixture("test('x', () => { expect(1).toBe(1); });");
  const result = await cli([
    'review',
    file,
    '--type',
    'unit',
    '--format',
    'json',
  ]);
  expect(result.code, result.stderr).toBe(1);
  const audit = JSON.parse(result.stdout);
  expect(audit).not.toHaveProperty('schemaVersion');
  expect(audit).not.toHaveProperty('scope');
  expect(audit.tests[0]).not.toHaveProperty('testId');
  expect(audit.findings[0]).not.toHaveProperty('evidenceOffset');
});

it('compares existing baselines when v2 input is reached through a directory symlink', async () => {
  const { root } = await fixture('');
  const actual = join(root, 'actual');
  const alias = join(root, 'alias');
  await mkdir(actual);
  await writeFile(
    join(actual, 'case.test.ts'),
    "test('x', () => expect(1).toBe(1));",
  );
  await symlink(actual, alias, 'dir');
  const baseline = join(root, 'baseline.json');
  await writeFile(
    baseline,
    JSON.stringify({
      version: '1',
      id: 'main',
      findings: [
        {
          ruleId: 'UT002',
          filePath: 'case.test.ts',
          line: 1,
          classification: 'FAKE',
          severity: 'CRITICAL',
        },
      ],
    }),
  );
  const result = await cli([
    'review',
    alias,
    '--type',
    'unit',
    '--format',
    'json',
    '--schema-version',
    '2',
    '--identity-root',
    root,
    '--baseline',
    baseline,
  ]);
  expect(result.code, result.stderr).toBe(1);
  expect(JSON.parse(result.stdout).baseline).toMatchObject({
    historicalFindingCount: 1,
    newFindingCount: 0,
  });
});

it.each([
  [
    "function check() { expect(1).toBe(1); } test('a', () => check()); test('b', () => check());",
    1,
    1,
  ],
  [
    "test('a', () => expect(value).toBeTruthy()); test('b', () => expect(value).toBe(1));",
    0,
    0,
  ],
  ["test('a', () => expect(value).toBe(1));", 0, 0],
  [
    "test('a', () => expect(1).toBe(1)); test('b', () => expect(value).toBeTruthy());",
    1,
    1,
  ],
  [
    "function callback() { expect(1).toBe(1); } describe('suite', () => test('a', callback));",
    1,
    1,
  ],
  ['const broken = ;', 2, 2],
] as const)(
  'projects v2 source through the reference script and gate',
  async (source, reviewCode, gateCode) => {
    const { root, file } = await fixture(source);
    const review = await cli([
      'review',
      file,
      '--type',
      'unit',
      '--format',
      'json',
      '--schema-version',
      '2',
      '--identity-root',
      root,
    ]);
    expect(review.code, review.stderr).toBe(reviewCode);
    const auditPath = join(root, 'audit.json');
    const envelopePath = join(root, 'envelope.json');
    const policyPath = join(root, 'policy.json');
    await writeFile(auditPath, review.stdout);
    await writeFile(
      policyPath,
      JSON.stringify({
        version: '1',
        id: 'gate',
        mode: 'gate',
        blockOn: ['FAKE'],
      }),
    );
    const script = fileURLToPath(
      new URL(
        '../../.github/scripts/create-decision-envelope.mjs',
        import.meta.url,
      ),
    );
    const projected = spawnSync(process.execPath, [script, auditPath], {
      encoding: 'utf8',
    });
    expect(projected.status, projected.stderr).toBe(0);
    expect(JSON.parse(projected.stdout).version).toBe('2');
    await writeFile(envelopePath, projected.stdout);
    const decision = await cli(['decision', envelopePath]);
    expect(decision.code, decision.stderr).toBe(0);
    const gate = await cli(['gate', policyPath, envelopePath]);
    expect(gate.code, gate.stderr).toBe(gateCode);
  },
);

it('rejects malformed v2 envelopes at both decision and gate boundaries', async () => {
  const { root } = await fixture('');
  const envelopePath = join(root, 'envelope.json');
  const policyPath = join(root, 'policy.json');
  await writeFile(envelopePath, JSON.stringify({ version: '2', audit: {} }));
  await writeFile(
    policyPath,
    JSON.stringify({
      version: '1',
      id: 'gate',
      mode: 'gate',
      blockOn: ['FAKE'],
    }),
  );
  for (const args of [
    ['decision', envelopePath],
    ['gate', policyPath, envelopePath],
  ]) {
    const result = await cli(args);
    expect(result.code).toBe(2);
    expect(result.stdout).toBe('');
    expect(result.stderr).toMatch(/error/i);
  }
});
