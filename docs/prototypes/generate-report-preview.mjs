import { mkdtemp, mkdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { auditPath } from '../../dist/core/audit.js';
import { renderHtml } from '../../dist/reporters.js';

const output = process.argv[2];
if (!output)
  throw new Error('Provide an output directory for the visual preview.');
const destination = resolve(output);
await mkdir(destination, { recursive: true });
const root = await mkdtemp(join(tmpdir(), 'ata-visual-source-'));
const file = join(root, 'suite.test.ts');
const source = [
  "import { test, expect } from 'vitest';",
  'function check() { expect(1).toBe(1); }',
  '',
  "describe('checkout', () => {",
  "  test('checkout A', () => check());",
  "  test('checkout B', () => check());",
  "  test('status', () => expect(status).toBeTruthy());",
  "  test('response', () => expect(status).toBe('ok'));",
  '});',
].join('\n');

try {
  for (const [name, content, locale] of [
    ['findings', source, 'en'],
    ['parser', 'const broken = ;', 'zh-CN'],
  ]) {
    await writeFile(file, content);
    const sources = new Map();
    const result = await auditPath(file, {
      schemaVersion: '2',
      identityRoot: root,
      onSource: (path, text) => sources.set(path, text),
    });
    const html = renderHtml(result, locale, sources)
      .split(await realpath(file))
      .join('suite.test.ts');
    await writeFile(join(destination, name + '.html'), html);
  }
  await writeFile(
    join(destination, 'preview.html'),
    `<!doctype html>
<html><head><meta charset="utf-8"><title>Implemented report preview</title>
<style>html,body{margin:0;width:var(--w,1440px);height:var(--h,900px);overflow:visible}iframe{display:block;width:var(--w,1440px);height:var(--h,900px);border:0}</style></head>
<body><iframe title="Implemented report viewport"></iframe><script>
const p=new URLSearchParams(location.search);
if(p.get('view')==='mobile'){document.documentElement.style.setProperty('--w','390px');document.documentElement.style.setProperty('--h','844px')}
document.querySelector('iframe').src=p.get('state')==='parser'?'parser.html':'findings.html';
</script></body></html>`,
  );
} finally {
  await rm(root, { recursive: true, force: true });
}
