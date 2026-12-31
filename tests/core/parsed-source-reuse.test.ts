import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';
import { auditPath, auditTestCases } from '../../src/core/audit';
import { extractTests } from '../../src/core/extractor';
import { evaluateRules } from '../../src/core/rule-engine';
import { sourceFileFor } from '../../src/rules/utils';
import type { TestCase } from '../../src/core/types';

it('reuses one parsed source per file while keeping ASTs out of reports', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ata-parsed-source-'));
  try {
    const first = join(root, 'first.test.ts');
    const second = join(root, 'second.test.ts');
    const source =
      "import { test, expect } from 'vitest';\ntest('a', () => { expect(1).toBe(1); });\ntest('b', () => { expect(value).toBe(expected); });";
    await writeFile(first, source);
    await writeFile(second, source);
    const tests = extractTests(first);
    const other = extractTests(second);
    expect(tests).toHaveLength(2);
    expect(sourceFileFor(tests[0]!)).toBe(sourceFileFor(tests[1]!));
    expect(sourceFileFor(tests[0]!)).not.toBe(sourceFileFor(other[0]!));
    const result = await auditPath(root, 'unit');
    expect(JSON.stringify(result)).not.toContain('analysisContext');
    expect(result.findings).toEqual([
      ...evaluateRules(tests[0]!),
      ...evaluateRules(tests[1]!),
      ...evaluateRules(other[0]!),
      ...evaluateRules(other[1]!),
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it('preserves complete public audit output for the versioned corpus', async () => {
  const manifest = JSON.parse(
    await readFile('benchmarks/manifest.json', 'utf8'),
  ) as {
    cases: { sourcePath: string; type: TestCase['type'] }[];
  };
  for (const fixture of manifest.cases) {
    const tests = extractTests(resolve('benchmarks', fixture.sourcePath)).map(
      (test) => ({
        ...test,
        type: fixture.type,
      }),
    );
    const reparsed = tests.map((test) => {
      const context = test.analysisContext!;
      return {
        ...test,
        analysisContext: {
          source: context.source,
          callbackStart: context.callbackStart,
          playwrightRequestFixture: context.playwrightRequestFixture,
        },
      };
    });
    expect(auditTestCases(tests), fixture.sourcePath).toEqual(
      auditTestCases(reparsed),
    );
  }
});
