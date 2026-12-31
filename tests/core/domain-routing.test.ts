import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { auditPath, type ReviewType } from '../../src/core/audit';
import { RULE_CATALOG } from '../../src/rules/catalog';

it('records current auto and explicit domain routing without inferring API intent', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ata-domain-routing-'));
  try {
    const file = join(root, 'routing.test.ts');
    async function observe(source: string, type: ReviewType) {
      await writeFile(file, source);
      const result = await auditPath(file, type);
      return {
        types: result.tests.map((test) => test.type),
        frameworks: result.tests.map((test) => test.framework),
        findings: result.findings.map((finding) => finding.ruleId),
      };
    }
    const unit =
      "import { test } from 'vitest'; test('action', () => { run(); });";
    const api =
      "import { test, expect } from 'vitest'; test('status', () => { expect(response.status).toBe(200); });";
    const browser =
      "import { test } from '@playwright/test'; test('navigation', async ({ page }) => { await page.goto('/'); });";
    expect(await observe(unit, 'auto')).toEqual({
      types: ['unknown'],
      frameworks: ['vitest'],
      findings: ['UT001'],
    });
    expect(await observe(unit, 'api')).toEqual({
      types: ['api'],
      frameworks: ['vitest'],
      findings: [],
    });
    expect(await observe(api, 'auto')).toEqual({
      types: ['unknown'],
      frameworks: ['vitest'],
      findings: [],
    });
    expect(await observe(api, 'api')).toEqual({
      types: ['api'],
      frameworks: ['vitest'],
      findings: ['API001'],
    });
    expect(await observe(browser, 'auto')).toEqual({
      types: ['e2e'],
      frameworks: ['playwright'],
      findings: ['E2E001'],
    });
    expect(await observe(browser, 'unit')).toEqual({
      types: ['unit'],
      frameworks: ['playwright'],
      findings: ['UT001'],
    });
    expect(await observe(browser, 'api')).toEqual({
      types: ['api'],
      frameworks: ['playwright'],
      findings: [],
    });
    const request =
      "import { test } from '@playwright/test'; test('request', async ({ request }) => { try { await request.get('/items'); } catch {} });";
    expect(await observe(request, 'api')).toEqual({
      types: ['api'],
      frameworks: ['playwright'],
      findings: ['API010'],
    });
    const ordinary =
      "import { test, expect } from 'vitest'; test('local', async () => { const request = { get: async () => value }; try { await request.get('/items'); } catch {} expect(actual).toEqual(expected); });";
    expect(await observe(ordinary, 'api')).toEqual({
      types: ['api'],
      frameworks: ['vitest'],
      findings: [],
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it('keeps first-framework behavior for mixed files and parser diagnostics independent of type', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ata-domain-mixed-'));
  try {
    const file = join(root, 'mixed.test.ts');
    await writeFile(
      file,
      [
        "import { test as unit, expect } from 'vitest';",
        "import { test as browser } from '@playwright/test';",
        "unit('one', () => expect(1).toBe(1));",
        "browser('two', async ({ page }) => { await expect(page).toHaveURL('/'); });",
        'const invalid = ;',
      ].join('\n'),
    );
    for (const type of ['auto', 'unit', 'api', 'e2e'] as const) {
      const result = await auditPath(file, type);
      expect(result.tests.map((test) => test.framework)).toEqual([
        'vitest',
        'vitest',
      ]);
      expect(
        result.findings.filter((finding) => finding.ruleId === 'PARSER001'),
      ).toHaveLength(1);
      expect(result.summary.invalid).toBe(1);
      const ids = result.findings.map((finding) => finding.ruleId);
      expect(ids).toEqual(
        type === 'e2e'
          ? ['E2E002', 'PARSER001']
          : type === 'api'
            ? ['PARSER001']
            : ['UT002', 'PARSER001'],
      );
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it('keeps both applicability matrices aligned with the rule catalog', async () => {
  const expected = RULE_CATALOG.map((rule) => rule.id).sort();
  for (const path of [
    'docs/rule-applicability.md',
    'docs/zh/rule-applicability.md',
  ]) {
    const text = await readFile(path, 'utf8');
    const ids = [
      ...text.matchAll(/^\| (UT\d{3}|API\d{3}|E2E\d{3}|PARSER\d{3})\s*\|/gm),
    ].map((match) => match[1]);
    expect(ids.sort(), path).toEqual(expected);
  }
});
