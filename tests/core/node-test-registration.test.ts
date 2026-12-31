import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { extractTests } from '../../src/core/extractor';
import { evaluateRules } from '../../src/core/rule-engine';

it('extracts Node callback-only, options, named, and empty-name registrations once', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ata-node-registration-'));
  try {
    const file = join(root, 'node.test.ts');
    await writeFile(
      file,
      [
        "import test, { it as example, describe as group } from 'node:test';",
        'function declared() {}',
        'const assigned = () => {};',
        'test(() => {});',
        'test(function named() {});',
        'test(declared);',
        'test({ timeout: 1000 }, assigned);',
        "test('', () => {});",
        "example('', function explicit() {});",
        "test('label', { timeout: 1000 }, () => {});",
        'test.skip(assigned);',
        'group(() => { test(() => {}); });',
        "wrapper(() => {}); test('no callback');",
      ].join('\n'),
    );
    const tests = extractTests(file);
    expect(
      tests.map(({ name, line, framework }) => [name, line, framework]),
    ).toEqual([
      ['<anonymous>', 4, 'node-test'],
      ['named', 5, 'node-test'],
      ['declared', 2, 'node-test'],
      ['assigned', 3, 'node-test'],
      ['<anonymous>', 8, 'node-test'],
      ['explicit', 9, 'node-test'],
      ['label', 10, 'node-test'],
      ['assigned', 3, 'node-test'],
      ['<anonymous> > <anonymous>', 12, 'node-test'],
    ]);
    for (const test of tests) {
      expect(evaluateRules(test).map((finding) => finding.ruleId)).toEqual([
        'UT001',
      ]);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it('recognizes CommonJS Node aliases and excludes shadowed or unsupported wrappers', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ata-node-alias-'));
  try {
    const file = join(root, 'node.test.js');
    await writeFile(
      file,
      [
        "const { test: check, it: example } = require('node:test');",
        'const callback = function inner() {};',
        'check(callback);',
        'example({ timeout: 1000 }, () => {});',
        'const options = { timeout: 1000 };',
        'check(options, function fromOptions() {});',
        "if (condition) { const options = 'dynamic name'; check(options, () => {}); }",
        'check({}, {}, function invalid() {});',
        'let mutable = {}; check(mutable, function mutableOptions() {});',
        'if (condition) { const local = {} as const; check(local, function localOptions() {}); }',
        'function invoke(options) { check(options, function shadowedOptions() {}); }',
        'invoke(123);',
        'function local(check) { check(() => {}); }',
        'local(other);',
        'check.each([1])(() => {});',
        'wrap(() => {});',
      ].join('\n'),
    );
    expect(extractTests(file).map((test) => test.name)).toEqual([
      'inner',
      '<anonymous>',
      'fromOptions',
      'localOptions',
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
