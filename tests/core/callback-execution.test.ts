import * as ts from 'typescript';
import { expect, it } from 'vitest';
import { isExecutableCallback } from '../../src/rules/callback-execution';
import { isFunctionNode } from '../../src/rules/ast-functions';

it('distinguishes guaranteed array callbacks from empty and unknown receivers', () => {
  const source = ts.createSourceFile(
    'callbacks.test.ts',
    '[1].map(() => 1); [].map(() => 2); values.map(() => 3);',
    ts.ScriptTarget.Latest,
    true,
  );
  const callbacks: boolean[] = [];
  function visit(node: ts.Node) {
    if (isFunctionNode(node)) {
      callbacks.push(isExecutableCallback(node, undefined, 'vitest'));
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  expect(callbacks).toEqual([true, false, false]);
});
