import * as ts from 'typescript';
import { isAbruptStatement, isExcludedBranch } from './source-flow.js';
import { isFunctionNode, type FunctionNode } from './ast-functions.js';
import { isReachableLocalHelper } from './local-helper-reachability.js';
import {
  isExecutableCallback,
  isOpaqueCallCallback,
  isUncertainArrayCallback,
  isUncertainLocalHelperCallback,
} from './callback-execution.js';
import { resolveLocalCallback } from '../core/callback-resolution.js';
import type { Framework } from '../core/types.js';

export interface ExecutableTraversalOptions {
  readonly expectBindings?: readonly string[];
  readonly framework?: Framework;
  readonly rootCallbackStart?: number;
}

export type ExecutableTraversal = typeof visitExecutableNodes;

export function visitExecutableNodes(
  root: ts.Node,
  predicate: (node: ts.Node) => void,
  options: ExecutableTraversalOptions = {},
): ts.Node[] {
  const rootCallback = testCallbackIn(root, options.rootCallbackStart);
  if (options.rootCallbackStart !== undefined && !rootCallback) return [];
  const traversalRoot = rootCallback ?? root;
  const reachableHelperCache = new WeakMap<
    ts.Node,
    ReadonlySet<FunctionNode>
  >();
  const visitedFunctions = new Set<FunctionNode>();
  const uncertainCallbacks: ts.Node[] = [];

  function visit(node: ts.Node): void {
    if (isFunctionNode(node)) {
      if (visitedFunctions.has(node)) return;
      visitedFunctions.add(node);
    }
    predicate(node);

    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const helper = resolveLocalCallback(
        node.expression.text,
        node,
        node.getSourceFile(),
      );
      if (helper && helper !== rootCallback) visit(helper);
    }

    let terminated = false;
    ts.forEachChild(node, (child) => {
      if (terminated || isExcludedBranch(node, child)) return;
      if (
        isFunctionNode(child) &&
        child !== rootCallback &&
        !isExecutableCallback(
          child,
          rootCallback,
          options.framework,
          options.expectBindings,
        ) &&
        !isReachableLocalHelper(child, reachableHelperCache)
      ) {
        if (
          isUncertainArrayCallback(child) ||
          isUncertainLocalHelperCallback(child) ||
          isOpaqueCallCallback(child)
        ) {
          uncertainCallbacks.push(child);
        }
        return;
      }
      visit(child);
      if (
        (ts.isBlock(node) ||
          ts.isSourceFile(node) ||
          ts.isCaseClause(node) ||
          ts.isDefaultClause(node)) &&
        ts.isStatement(child) &&
        isAbruptStatement(child)
      )
        terminated = true;
    });
  }

  visit(traversalRoot);
  return uncertainCallbacks;
}

function testCallbackIn(
  node: ts.Node,
  callbackStart?: number,
): FunctionNode | undefined {
  if (ts.isSourceFile(node)) {
    if (callbackStart !== undefined) {
      const sourceFile = node;
      let found: FunctionNode | undefined;
      function findCallback(current: ts.Node): void {
        if (found) return;
        if (
          isFunctionNode(current) &&
          current.getStart(sourceFile) === callbackStart
        ) {
          found = current;
          return;
        }
        ts.forEachChild(current, findCallback);
      }
      findCallback(node);
      return found;
    }

    for (const statement of node.statements) {
      const callback = firstFunctionLike(statement);
      if (callback) return callback;
    }
  }
  return undefined;
}

function firstFunctionLike(node: ts.Node): FunctionNode | undefined {
  if (isFunctionNode(node)) return node;
  let found: FunctionNode | undefined;
  ts.forEachChild(node, (child) => {
    if (found || isFunctionNode(child)) {
      if (!found && isFunctionNode(child)) found = child;
      return;
    }
    found = firstFunctionLike(child);
  });
  return found;
}
