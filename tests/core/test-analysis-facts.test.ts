import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Node } from 'typescript';
import { expect, it, vi } from 'vitest';
import { extractTests } from '../../src/core/extractor';
import { evaluateRules } from '../../src/core/rule-engine';
import * as traversal from '../../src/rules/ast-traversal';
import { analyzeTest } from '../../src/rules/test-analysis';

it('shares bounded traversals within an evaluation and isolates callbacks and later evaluations', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ata-analysis-facts-'));
  const visit = vi.spyOn(traversal, 'visitExecutableNodes');
  try {
    const file = join(root, 'facts.test.ts');
    await writeFile(
      file,
      "import { test, expect } from 'vitest';\ntest('literal', () => { expect(1).toBe(1); });\ntest('value', () => { expect(value).toBe(expected); });\n",
    );
    const [literal, value] = extractTests(file);
    expect(literal).toBeDefined();
    expect(value).toBeDefined();
    expect(evaluateRules(literal!).map((finding) => finding.ruleId)).toContain(
      'UT002',
    );
    expect(evaluateRules(value!)).toEqual([]);
    const visitsFor = (start: number | undefined) =>
      visit.mock.calls.filter(
        ([, , options]) => options?.rootCallbackStart === start,
      ).length;
    const literalStart = literal!.analysisContext!.callbackStart;
    const valueStart = value!.analysisContext!.callbackStart;
    // Framework matchers and framework-independent count guards use distinct traversal options.
    expect(visitsFor(literalStart)).toBe(2);
    expect(visitsFor(valueStart)).toBe(2);
    evaluateRules(literal!);
    expect(visitsFor(literalStart)).toBe(4);
    expect(visitsFor(valueStart)).toBe(2);
  } finally {
    visit.mockRestore();
    await rm(root, { recursive: true, force: true });
  }
});

it('preserves traversal results for distinct framework and callback options', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ata-facts-options-'));
  try {
    const file = join(root, 'options.test.ts');
    await writeFile(
      file,
      "import { test, expect as check } from 'vitest';\ntest('first', () => { [1].forEach(() => check(1).toBe(1)); opaque(() => check(2).toBe(2)); });\ntest('second', () => { check(value).toBe(expected); });\n",
    );
    const [first, second] = extractTests(file);
    const analysis = analyzeTest(first!);
    const source = analysis.sourceFile;
    const options = [
      {
        framework: 'vitest' as const,
        expectBindings: first!.expectBindings,
        rootCallbackStart: first!.analysisContext!.callbackStart,
      },
      {
        expectBindings: first!.expectBindings,
        rootCallbackStart: first!.analysisContext!.callbackStart,
      },
      {
        framework: 'vitest' as const,
        expectBindings: second!.expectBindings,
        rootCallbackStart: second!.analysisContext!.callbackStart,
      },
    ];
    for (const option of [...options, ...options]) {
      const expected: string[] = [];
      const actual: string[] = [];
      const describe = (node: Node) => `${node.kind}:${node.pos}:${node.end}`;
      const expectedUncertain = traversal.visitExecutableNodes(
        source,
        (node) => expected.push(describe(node)),
        option,
      );
      const actualUncertain = analysis.visit(
        source,
        (node) => actual.push(describe(node)),
        option,
      );
      expect(actual).toEqual(expected);
      expect(actualUncertain).toEqual(expectedUncertain);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
