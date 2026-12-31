import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { runCli } from '../src/cli';
import { auditPath } from '../src/core/audit';
import { renderHtml, renderJson, renderText } from '../src/reporters';

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
  );
});

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'ata-report-ownership-'));
  roots.push(root);
  const file = join(root, 'suite.test.ts');
  const source = [
    "import { test, expect } from 'vitest';",
    '// </script><img src=x onerror=alert(1)>',
    'function check() { expect(1).toBe(1); }',
    "test('first', () => check());",
    "test('second', () => check());",
    "test('status', () => expect(status).toBeTruthy());",
    "test('response', () => expect(status).toBe('ok'));",
  ].join('\n');
  await writeFile(file, source);
  return { root, file, source };
}

it('renders owned findings with safe source locations and explains the scope before scores', async () => {
  const { root, file } = await fixture();
  const sources = new Map<string, string>();
  const result = await auditPath(file, {
    schemaVersion: '2',
    identityRoot: root,
    onSource: (path, source) => sources.set(path, source),
  });
  const html = renderHtml(result, 'en', sources);
  expect(html.indexOf('Audit items')).toBeLessThan(
    html.indexOf('Extraction scope'),
  );
  expect(html.indexOf('Extraction scope')).toBeLessThan(
    html.indexOf('Fake Test Ratio'),
  );
  expect(html).toContain('FAKE / assessed items');
  expect(html).toContain('25 per critical');
  expect(html).toContain('Owning test');
  expect(html).toContain('Evidence');
  expect(html).toContain('first');
  expect(html).toContain('second');
  expect(html).toMatch(/href="#source-\d+"/);
  expect(html).toContain('function check()');
  expect(html).not.toContain('</script><img');
  expect(html).toContain('&lt;/script&gt;&lt;img');
  expect(html).toContain('aria-expanded="false"');
  expect(html).toContain('@media (max-width: 720px)');
  expect(html).toContain('Reset filters');
  expect(renderJson(result)).not.toContain('onSource');
  expect(renderHtml(result, 'zh-CN', sources)).toContain('所属测试');
  expect(renderHtml(result, 'zh-CN', sources)).toContain('提取范围');
});

it('shows parser evidence without an owning test and explains unassessed scores', async () => {
  const { root } = await fixture();
  const file = join(root, 'broken.test.ts');
  await writeFile(file, 'const broken = ;');
  const sources = new Map<string, string>();
  const result = await auditPath(file, {
    schemaVersion: '2',
    identityRoot: root,
    onSource: (path, source) => sources.set(path, source),
  });
  const html = renderHtml(result, 'en', sources);
  expect(html).toContain('PARSER001');
  expect(html).toContain('Evidence');
  expect(html).not.toContain('Owning test');
  expect(html).toContain('including parser diagnostics');
  const text = renderText(result);
  expect(text.indexOf('Extraction scope')).toBeLessThan(
    text.indexOf('Fake Test Ratio'),
  );
  expect(text).toContain('0 / 1 assessed');
});

it('supports opt-in HTML through the CLI while leaving default HTML source-free', async () => {
  const { root, file } = await fixture();
  const output = join(root, 'report.html');
  let stderr = '';
  const io = {
    stdout: () => {},
    stderr: (text: string) => {
      stderr += text;
    },
  };
  const code = await runCli(
    [
      'review',
      file,
      '--type',
      'unit',
      '--format',
      'html',
      '--schema-version',
      '2',
      '--identity-root',
      root,
      '--output',
      output,
    ],
    io,
  );
  expect(stderr).toBe('');
  expect(code).toBe(1);
  expect(await readFile(output, 'utf8')).toContain('Owning test');
  const legacy = renderHtml(await auditPath(file));
  expect(legacy).not.toContain('function check()');
});

it('explains zero denominators and per-finding deductions in both text locales', async () => {
  const { root } = await fixture();
  const empty = join(root, 'empty.test.ts');
  await writeFile(
    empty,
    "test('meaningful', () => expect(value).toBe(expected));",
  );
  const unassessed = await auditPath(empty, {
    schemaVersion: '2',
    identityRoot: root,
  });
  expect(renderText(unassessed)).toContain('No assessed items');
  expect(renderText(unassessed, 'zh-CN')).toContain('无已评估项');
  expect(renderHtml(unassessed, 'en')).toContain('No assessed items');
  expect(renderHtml(unassessed, 'zh-CN')).toContain('无已评估项');
  const { file } = await fixture();
  const result = await auditPath(file);
  expect(renderText(result)).toContain('per finding');
  expect(renderText(result, 'zh-CN')).toContain('按发现项');
});

it('counts one test and deducts trust per finding when a test has multiple findings', async () => {
  const { root } = await fixture();
  const file = join(root, 'multiple.test.ts');
  await writeFile(
    file,
    "test('many', () => { expect(1).toBe(1); expect(2).toBe(2); });",
  );
  const result = await auditPath(file, {
    schemaVersion: '2',
    identityRoot: root,
  });
  expect(result.summary.fake).toBe(1);
  expect(result.findings).toHaveLength(2);
  expect(result.summary.trustScore).toBe(50);
  expect(renderText(result)).toContain('1 / 1 assessed');
  expect(renderHtml(result)).toContain('2 critical');
});

it('shows counts and scope before scores in the default source-free HTML report', async () => {
  const { file } = await fixture();
  const html = renderHtml(await auditPath(file));
  expect(html.indexOf('Audit items')).toBeLessThan(
    html.indexOf('Extraction scope'),
  );
  expect(html.indexOf('Extraction scope')).toBeLessThan(
    html.indexOf('Fake Test Ratio'),
  );
  expect(html).toContain('Invalid source (INVALID)');
  expect(html).toContain('per finding');
  expect(html).not.toContain('function check()');
});
