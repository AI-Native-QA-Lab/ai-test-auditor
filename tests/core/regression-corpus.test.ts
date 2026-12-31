import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { runBenchmark } from '../../src/core/benchmark';

it('keeps the source-only regression cases, provenance and exclusions aligned', async () => {
  const manifest = JSON.parse(
    await readFile('benchmarks/manifest.json', 'utf8'),
  ) as {
    cases: { id: string; sourcePath: string; nonTriggers: string[] }[];
  };
  const provenance = JSON.parse(
    await readFile('benchmarks/regression/provenance.json', 'utf8'),
  ) as Record<string, { origin: string; category: string }>;
  const cases = manifest.cases.filter((item) =>
    item.sourcePath.startsWith('regression/'),
  );
  expect(cases.map((item) => item.id).sort()).toEqual(
    Object.keys(provenance).sort(),
  );
  expect(cases.map((item) => item.id).sort()).toEqual([
    'reg-api-fixture-catch',
    'reg-api-ordinary-object',
    'reg-awaited-promise',
    'reg-conditional-assertion',
    'reg-fixture-request',
    'reg-imported-helper',
    'reg-jest-parameterized',
    'reg-local-helper',
    'reg-locator-alias',
    'reg-node-anonymous-literal',
    'reg-node-native-identity',
    'reg-page-object',
    'reg-shared-assertion',
    'reg-shared-fake-assertion',
    'reg-unawaited-promise-catch',
    'reg-unreachable-catch',
    'reg-vitest-conditional-registration',
  ]);
  for (const item of cases) {
    expect(item.nonTriggers.length, item.id).toBeGreaterThan(0);
    const source = provenance[item.id]!;
    expect(['compatibility', 'false-positive', 'false-negative']).toContain(
      source.category,
    );
    await access(resolve(source.origin));
  }
  const run = await runBenchmark('benchmarks/manifest.json');
  expect(
    run.cases.filter(
      (item) =>
        cases.some((entry) => entry.id === item.id) && item.status !== 'passed',
    ),
  ).toEqual([]);
});

it('records each owner of shared deterministic evidence in the v2 corpus', async () => {
  const run = await runBenchmark('benchmarks/manifest.json');
  expect(run.version).toBe('2');
  const shared = run.cases.find(
    (item) => item.id === 'reg-shared-fake-assertion',
  );
  expect(shared?.status).toBe('passed');
  expect(shared?.expectedFindings).toHaveLength(2);
  const owners = shared!.expectedFindings;
  expect(new Set(owners.map((finding) => finding.testId)).size).toBe(2);
  expect(new Set(owners.map((finding) => finding.evidenceOffset)).size).toBe(1);
  expect(owners[0]?.evidenceOffset).toBeDefined();
});
