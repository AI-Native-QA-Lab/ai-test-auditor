import { expect, it } from 'vitest';
import { instrumentJavaScript } from '../../benchmarks/performance/instrument.mjs';

it('instruments source creation without changing unrelated calls', () => {
  const result = instrumentJavaScript(
    'return ts.createSourceFile(path, text);',
    'core/example.js',
  );
  expect(result).toContain(
    'globalThis.__ataPerformance.createSourceFile(ts, path, text)',
  );
});

it('requires both principal traversal landmarks in the compiled analyzer', () => {
  expect(() =>
    instrumentJavaScript(
      'export function visitExecutableNodes() {}',
      'rules/ast-traversal.js',
    ),
  ).toThrow();
  const source =
    'export function visitExecutableNodes(root) { function visit(node) { if (isFunctionNode(node)) return; } }';
  const instrumented = instrumentJavaScript(source, 'rules/ast-traversal.js');
  expect(instrumented).toContain('globalThis.__ataPerformance.traversals++');
  expect(instrumented).toContain('globalThis.__ataPerformance.visitedNodes++');
});
