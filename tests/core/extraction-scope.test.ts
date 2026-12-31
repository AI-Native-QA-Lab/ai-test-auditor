import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { auditPath } from '../../src/core/audit';
import { runCli } from '../../src/cli';
import { parseDecisionEnvelope } from '../../src/core/decision';
import { renderJson, renderText } from '../../src/reporters';

it('counts discovered, selected, parsed and registered source with separate diagnostic units', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ata-scope-'));
  try {
    await writeFile(
      join(root, 'selected.test.ts'),
      [
        "import { test, expect } from 'vitest';",
        "test('works', () => expect(value).toBe(expected));",
        "test('unresolved', importedCallback);",
      ].join('\n'),
    );
    await writeFile(
      join(root, 'invalid.test.ts'),
      'const first = ; const second = ;',
    );
    await writeFile(
      join(root, 'excluded.test.ts'),
      "test('excluded', () => {});",
    );
    const configPath = join(root, 'config.json');
    await writeFile(
      configPath,
      JSON.stringify({ version: '1', exclude: ['excluded.test.ts'] }),
    );
    const result = await auditPath(root, { configPath });
    expect(result.scope).toEqual({
      version: '1',
      discoveredFiles: 3,
      selectedFiles: 2,
      filteredFiles: 1,
      parseAttempts: 2,
      candidateRegistrations: 2,
      extractedCallbacks: 1,
      unsupportedRegistrations: 1,
      parserDiagnostics: 2,
    });
    expect(result.tests).toHaveLength(1);
    expect(result.diagnostics).toHaveLength(2);
    expect(result.summary.invalid).toBe(2);
    expect(JSON.parse(renderJson(result))).not.toHaveProperty('scope');
    const version2 = await auditPath(root, {
      configPath,
      schemaVersion: '2',
      identityRoot: root,
    });
    expect(JSON.parse(renderJson(version2)).scope).toEqual(version2.scope);
    const envelope = parseDecisionEnvelope({
      version: '1',
      audit: {
        tests: result.tests,
        findings: result.findings,
        summary: result.summary,
      },
    });
    expect(envelope.audit.summary).toEqual(result.summary);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it('explains empty discovery, filtered files and zero extracted callbacks', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ata-scope-empty-'));
  try {
    const empty = await auditPath(root);
    expect(renderText(empty)).toContain('No supported test files were found');
    await writeFile(
      join(root, 'unresolved.test.ts'),
      "import { test } from 'vitest'; test('unresolved', importedCallback);",
    );
    const configPath = join(root, 'config.json');
    await writeFile(
      configPath,
      JSON.stringify({ version: '1', exclude: ['unresolved.test.ts'] }),
    );
    const filtered = await auditPath(root, { configPath });
    expect(renderText(filtered)).toContain(
      'No test files were selected after filtering',
    );
    expect(renderText(filtered, 'zh-CN')).toContain('筛选后未选中测试文件');
    const unresolved = await auditPath(root);
    expect(renderText(unresolved)).toContain(
      'No test callbacks were extracted',
    );
    expect(unresolved.scope?.unsupportedRegistrations).toBe(1);
    expect(unresolved.summary.fake).toBe(0);
    expect(unresolved.summary.invalid).toBe(0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it('counts parameterized registrations once and preserves CLI exit semantics', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ata-scope-parameterized-'));
  try {
    const file = join(root, 'parameterized.test.ts');
    await writeFile(
      file,
      [
        "import { test, expect } from 'vitest';",
        "test.each([1, 2])('value %s', (value) => expect(value).toBe(1));",
        "test.skipIf(condition)('conditional', () => expect(value).toBe(expected));",
        'test.each([1]);',
      ].join('\n'),
    );
    const result = await auditPath(file);
    expect(result.scope).toMatchObject({
      candidateRegistrations: 2,
      extractedCallbacks: 2,
      unsupportedRegistrations: 0,
    });
    const output = await invokeReview(file);
    expect(output.code).toBe(0);
    await writeFile(
      file,
      "import { test } from 'vitest'; test('fake', () => {});",
    );
    expect((await invokeReview(file)).code).toBe(1);
    await writeFile(file, 'const invalid = ;');
    expect((await invokeReview(file)).code).toBe(2);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

async function invokeReview(path: string): Promise<{ code: number }> {
  const code = await runCli(['review', path, '--format', 'json'], {
    stdout: () => {},
    stderr: () => {},
  });
  return { code };
}
