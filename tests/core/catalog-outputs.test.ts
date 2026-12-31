import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';
import { auditBenchmarkFixture, auditPath } from '../../src/core/audit';
import { evaluateRules } from '../../src/core/rule-engine';
import type { Finding, TestCase } from '../../src/core/types';
import { RULE_CATALOG } from '../../src/rules/catalog';

function tuple(
  finding: Pick<
    Finding,
    'ruleId' | 'classification' | 'severity' | 'confidence'
  >,
) {
  return [
    finding.ruleId,
    finding.classification,
    finding.severity,
    finding.confidence,
  ].join(':');
}

function review(body: string, type: TestCase['type']): Finding[] {
  return evaluateRules({
    filePath: 'example.test.ts',
    name: 'example',
    type,
    framework: type === 'e2e' ? 'playwright' : 'vitest',
    line: 1,
    source: `async () => { ${body} }`,
    body,
  });
}

it('observes every declared catalog outcome in actual source analysis', async () => {
  const manifest = JSON.parse(
    await readFile('benchmarks/manifest.json', 'utf8'),
  ) as {
    cases: { sourcePath: string; type: 'unit' | 'api' | 'e2e' }[];
  };
  const findings: Finding[] = [];
  for (const fixture of manifest.cases) {
    const result = await auditBenchmarkFixture(
      resolve('benchmarks', fixture.sourcePath),
      fixture.type,
    );
    findings.push(...result.findings);
  }
  for (const [body, type] of [
    ['run();', 'unit'],
    ['opaque(() => expect(value).toBe(expected));', 'unit'],
    ['expect(value).toEqual(value);', 'unit'],
    ['expect(value).toBeTruthy();', 'unit'],
    ['try { expect(value).toBe(expected); } catch {}', 'unit'],
    ['try { run(); } catch {}', 'unit'],
    ['page.goto("/");', 'e2e'],
    ['expect(response.status).toBe(200);', 'api'],
    ['await expect(page).toHaveURL("/");', 'e2e'],
    ['await expect(page).toBeVisible();', 'e2e'],
    ['await page.waitForTimeout(1);', 'e2e'],
    ['page.locator(".button");', 'e2e'],
    ['opaque(() => expect(page).toHaveTitle("x"));', 'e2e'],
    ['try { await expect(page).toBeVisible(); } catch {}', 'e2e'],
  ] as const)
    findings.push(...review(body, type));

  const root = await mkdtemp(join(tmpdir(), 'ata-catalog-'));
  try {
    const path = join(root, 'invalid.test.ts');
    await writeFile(path, "test('invalid', () => { const value = ; });");
    findings.push(...(await auditPath(path)).findings);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
  const observed = [...new Set(findings.map(tuple))].sort();
  const declared = RULE_CATALOG.flatMap((rule) =>
    rule.outcomes.map((outcome) => tuple({ ruleId: rule.id, ...outcome })),
  ).sort();
  expect({
    missing: declared.filter((item) => !observed.includes(item)),
    unexpected: observed.filter((item) => !declared.includes(item)),
  }).toEqual({ missing: [], unexpected: [] });
});
