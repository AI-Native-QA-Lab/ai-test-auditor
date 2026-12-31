import { createHash } from 'node:crypto';
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import {
  BenchmarkError,
  parseBenchmarkManifest,
  runBenchmark,
} from '../../src/core/benchmark';
import { runCli } from '../../src/cli';

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
  );
});

const source = [
  "import { test, expect } from 'vitest';",
  'function shared() { expect(1).toBe(1); }',
  "test('first', () => { shared(); expect(2).toBe(2); expect(3).toBe(3); });",
  "test('second', () => shared());",
].join('\n');
const id = (offset: number) =>
  createHash('sha256')
    .update('sample.test.ts\0' + offset)
    .digest('hex');
const first = id(source.indexOf("test('first'"));
const second = id(source.indexOf("test('second'"));
const expectations = [
  {
    ruleId: 'UT002',
    classification: 'FAKE',
    testId: first,
    evidenceOffset: source.indexOf('expect(1)'),
  },
  {
    ruleId: 'UT002',
    classification: 'FAKE',
    testId: first,
    evidenceOffset: source.indexOf('expect(2)'),
  },
  {
    ruleId: 'UT002',
    classification: 'FAKE',
    testId: first,
    evidenceOffset: source.indexOf('expect(3)'),
  },
  { ruleId: 'UT002', classification: 'FAKE', testId: second },
];
const manifest = {
  version: '2',
  cases: [
    {
      id: 'shared',
      sourcePath: 'sample.test.ts',
      type: 'unit',
      expectedFindings: expectations,
      nonTriggers: [],
    },
  ],
};

async function writeManifest(value: unknown, content = source) {
  const root = await mkdtemp(join(tmpdir(), 'ata-benchmark-owner-'));
  roots.push(root);
  await writeFile(join(root, 'sample.test.ts'), content);
  const path = join(root, 'manifest.json');
  await writeFile(path, JSON.stringify(value));
  return path;
}

it('compares owned findings as a multiset with optional evidence offsets', async () => {
  const result = await runBenchmark(await writeManifest(manifest));
  expect(result.version).toBe('2');
  expect(result.status).toBe('passed');
  expect(result.cases[0].actualFindings).toHaveLength(4);
  expect(result.cases[0].actualFindings.map((f) => f.testId)).toEqual([
    first,
    first,
    first,
    second,
  ]);
});

it('fails wrong owners even when aggregate rule and classification counts match', async () => {
  const content =
    "test('a', () => expect(1).toBe(1)); test('b', () => expect(value).toBeTruthy());";
  const swapped = [
    {
      ruleId: 'UT002',
      classification: 'FAKE',
      testId: id(content.indexOf("test('b'")),
    },
    {
      ruleId: 'UT004',
      classification: 'WEAK',
      testId: id(content.indexOf("test('a'")),
    },
  ];
  const value = {
    ...manifest,
    cases: [{ ...manifest.cases[0], expectedFindings: swapped }],
  };
  const result = await runBenchmark(await writeManifest(value, content));
  expect(result.status).toBe('failed');
  expect(result.cases[0].missingFindings).toHaveLength(2);
  expect(result.cases[0].unexpectedFindings).toHaveLength(2);
});

it.each([
  [expectations[0], expectations[0]],
  [expectations[0], { ...expectations[1], evidenceOffset: undefined }],
  [{ ruleId: 'UT002', classification: 'FAKE' }],
  [{ ruleId: 'PARSER001', classification: 'INVALID', testId: first }],
  [{ ruleId: 'UT002', classification: 'FAKE', testId: 'invalid' }],
])('rejects ambiguous or invalid v2 expectations', (...expectedFindings) => {
  expect(() =>
    parseBenchmarkManifest({
      ...manifest,
      cases: [{ ...manifest.cases[0], expectedFindings }],
    }),
  ).toThrow(BenchmarkError);
});

it('accepts parser expectations without an owner', () => {
  const parsed = parseBenchmarkManifest({
    ...manifest,
    cases: [
      {
        ...manifest.cases[0],
        expectedFindings: [{ ruleId: 'PARSER001', classification: 'INVALID' }],
      },
    ],
  });
  expect(parsed.version).toBe('2');
});

it('reports parser and non-trigger mismatches in v2', async () => {
  const parserManifest = {
    ...manifest,
    cases: [
      {
        ...manifest.cases[0],
        expectedFindings: [{ ruleId: 'PARSER001', classification: 'INVALID' }],
      },
    ],
  };
  const parser = await runBenchmark(
    await writeManifest(parserManifest, 'const broken = ;'),
  );
  expect(parser.status).toBe('passed');
  expect(parser.cases[0].actualFindings).toEqual([
    { ruleId: 'PARSER001', classification: 'INVALID' },
  ]);
  const forbidden = {
    ...manifest,
    cases: [
      { ...manifest.cases[0], expectedFindings: [], nonTriggers: ['UT002'] },
    ],
  };
  const result = await runBenchmark(await writeManifest(forbidden));
  expect(result.status).toBe('failed');
  expect(result.cases[0].nonTriggerViolations).toEqual(['UT002']);
  expect(result.cases[0].unexpectedFindings).toHaveLength(4);
});

it('rejects a v2 source symlink outside the manifest root', async () => {
  const path = await writeManifest(manifest);
  const outside = await mkdtemp(join(tmpdir(), 'ata-benchmark-outside-'));
  roots.push(outside);
  const target = join(outside, 'source.test.ts');
  await writeFile(target, source);
  const alias = join(dirname(path), 'alias.test.ts');
  await symlink(target, alias);
  await writeFile(
    path,
    JSON.stringify({
      ...manifest,
      cases: [{ ...manifest.cases[0], sourcePath: 'alias.test.ts' }],
    }),
  );
  await expect(runBenchmark(path)).rejects.toThrow(BenchmarkError);
});

it('returns CI failure for ownership mismatches and invalid input separately', async () => {
  const wrong = {
    ...manifest,
    cases: [
      {
        ...manifest.cases[0],
        expectedFindings: [
          { ruleId: 'UT002', classification: 'FAKE', testId: id(0) },
        ],
        nonTriggers: ['UT003'],
      },
    ],
  };
  const path = await writeManifest(wrong);
  let output = '';
  const io = {
    stdout: (text: string) => {
      output += text;
    },
    stderr: () => {},
  };
  expect(await runCli(['benchmark', path, '--format', 'json'], io)).toBe(1);
  const result = JSON.parse(output) as {
    cases: {
      missingFindings: unknown[];
      unexpectedFindings: unknown[];
      nonTriggerViolations: string[];
    }[];
  };
  expect(result.cases[0]?.missingFindings).toHaveLength(1);
  expect(result.cases[0]?.unexpectedFindings).toHaveLength(4);
  expect(result.cases[0]?.nonTriggerViolations).toEqual([]);
  await writeFile(
    path,
    JSON.stringify({
      ...manifest,
      cases: [
        { ...manifest.cases[0], expectedFindings: [], nonTriggers: ['UT002'] },
      ],
    }),
  );
  output = '';
  expect(await runCli(['benchmark', path, '--format', 'json'], io)).toBe(1);
  expect(JSON.parse(output).cases[0].nonTriggerViolations).toEqual(['UT002']);
  await writeFile(path, JSON.stringify({ ...manifest, cases: [] }));
  expect(await runCli(['benchmark', path, '--format', 'json'], io)).toBe(2);
});
