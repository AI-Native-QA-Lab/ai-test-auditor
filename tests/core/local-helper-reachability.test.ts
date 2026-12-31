import * as ts from 'typescript';
import { expect, it } from 'vitest';
import { isReachableLocalHelper } from '../../src/rules/local-helper-reachability';

it('keeps helper reachability within its lexical scope and ignores unreachable calls', () => {
  const source = ts.createSourceFile(
    'scope.test.ts',
    `function outer() {
      function direct() { indirect(); }
      function indirect() {}
      function hidden() {}
      function dead() {}
      direct();
      { const hidden = () => {}; hidden(); }
      return;
      dead();
    }`,
    ts.ScriptTarget.Latest,
    true,
  );
  const helpers = new Map<string, ts.FunctionDeclaration>();
  function collect(node: ts.Node) {
    if (ts.isFunctionDeclaration(node) && node.name)
      helpers.set(node.name.text, node);
    ts.forEachChild(node, collect);
  }
  collect(source);
  const cache = new WeakMap<ts.Node, ReadonlySet<ts.FunctionDeclaration>>();
  expect(isReachableLocalHelper(helpers.get('direct')!, cache)).toBe(true);
  expect(isReachableLocalHelper(helpers.get('indirect')!, cache)).toBe(true);
  expect(isReachableLocalHelper(helpers.get('hidden')!, cache)).toBe(false);
  expect(isReachableLocalHelper(helpers.get('dead')!, cache)).toBe(false);
});
