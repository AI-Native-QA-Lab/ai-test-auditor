import * as ts from 'typescript';
import {
  hasFunctionScopedVar,
  hasPotentialWriteInScope,
} from '../core/scope-analysis.js';
import { isFunctionNode, type FunctionNode } from './ast-functions.js';
import { isLocallyReachable } from './source-flow.js';

export function isReachableLocalHelper(
  node: FunctionNode,
  cache: WeakMap<ts.Node, ReadonlySet<FunctionNode>>,
): boolean {
  const scope = localFunctionScope(node);
  return scope ? reachableLocalHelpers(scope, cache).has(node) : false;
}

function reachableLocalHelpers(
  scope: ts.Node,
  cache: WeakMap<ts.Node, ReadonlySet<FunctionNode>>,
): ReadonlySet<FunctionNode> {
  const cached = cache.get(scope);
  if (cached) return cached;
  if (!ts.isBlock(scope) && !ts.isSourceFile(scope)) return new Set();

  const helpers: FunctionNode[] = [];
  function collectHelpers(node: ts.Node): void {
    if (isFunctionNode(node) && localFunctionScope(node) === scope) {
      helpers.push(node);
      return;
    }
    ts.forEachChild(node, collectHelpers);
  }
  collectHelpers(scope);

  const helpersByName = new Map<string, FunctionNode[]>();
  for (const helper of helpers) {
    const name = localFunctionName(helper);
    if (!name) continue;
    const namedHelpers = helpersByName.get(name) ?? [];
    namedHelpers.push(helper);
    helpersByName.set(name, namedHelpers);
  }

  const reachable = new Set<FunctionNode>();
  for (const helper of helpers) {
    if (callsHelper(scope, undefined, helper, scope, helpersByName)) {
      reachable.add(helper);
    }
  }

  let changed = true;
  while (changed) {
    changed = false;
    for (const caller of reachable) {
      for (const helper of helpers) {
        if (
          reachable.has(helper) ||
          !callsHelper(caller, caller, helper, scope, helpersByName)
        ) {
          continue;
        }
        reachable.add(helper);
        changed = true;
      }
    }
  }

  cache.set(scope, reachable);
  return reachable;
}

function callsHelper(
  callOwner: ts.Node,
  ownerFunction: FunctionNode | undefined,
  helper: FunctionNode,
  scope: ts.Block | ts.SourceFile,
  helpersByName: ReadonlyMap<string, readonly FunctionNode[]>,
): boolean {
  const helperName = localFunctionName(helper);
  if (!helperName) return false;
  const body =
    ownerFunction && 'body' in ownerFunction ? ownerFunction.body : callOwner;
  if (!body) return false;

  let found = false;
  function visit(node: ts.Node): void {
    if (found) return;
    if (node !== body && isFunctionNode(node)) return;
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === helperName &&
      isLocallyReachable(node, body) &&
      (helpersByName.get(helperName) ?? []).includes(helper) &&
      !functionShadowsName(ownerFunction, helperName) &&
      !isShadowedByNestedDeclaration(node, scope, helperName) &&
      !hasPotentialWriteInScope(scope, helperName, helper, node)
    ) {
      found = true;
      return;
    }
    ts.forEachChild(node, visit);
  }
  visit(body);
  return found;
}

function functionShadowsName(
  owner: FunctionNode | undefined,
  localName: string,
): boolean {
  if (!owner) return false;
  if (
    owner.parameters.some((parameter) =>
      bindingNameContains(parameter.name, localName),
    ) ||
    (ts.isFunctionExpression(owner) && owner.name?.text === localName)
  ) {
    return true;
  }
  return (
    'body' in owner &&
    owner.body !== undefined &&
    ((ts.isBlock(owner.body) &&
      blockDeclaresName(owner.body.statements, localName)) ||
      hasFunctionScopedVar(owner.body, localName))
  );
}

function isShadowedByNestedDeclaration(
  call: ts.CallExpression,
  scope: ts.Node,
  localName: string,
): boolean {
  let current: ts.Node | undefined = call.parent;
  while (current && current !== scope) {
    if (
      (ts.isBlock(current) &&
        blockDeclaresName(current.statements, localName)) ||
      (ts.isCaseBlock(current) &&
        current.clauses.some((clause) =>
          blockDeclaresName(clause.statements, localName),
        )) ||
      ((ts.isForStatement(current) ||
        ts.isForInStatement(current) ||
        ts.isForOfStatement(current)) &&
        current.initializer &&
        ts.isVariableDeclarationList(current.initializer) &&
        current.initializer.declarations.some((declaration) =>
          bindingNameContains(declaration.name, localName),
        )) ||
      (ts.isCatchClause(current) &&
        current.variableDeclaration &&
        bindingNameContains(current.variableDeclaration.name, localName))
    ) {
      return true;
    }
    current = current.parent;
  }
  return false;
}

function blockDeclaresName(
  statements: readonly ts.Statement[],
  localName: string,
): boolean {
  return statements.some((statement) => {
    if (ts.isVariableStatement(statement)) {
      return statement.declarationList.declarations.some((declaration) =>
        bindingNameContains(declaration.name, localName),
      );
    }
    if (
      ts.isFunctionDeclaration(statement) ||
      ts.isClassDeclaration(statement) ||
      ts.isEnumDeclaration(statement) ||
      ts.isImportEqualsDeclaration(statement)
    ) {
      return statement.name?.text === localName;
    }
    return false;
  });
}

function bindingNameContains(
  bindingName: ts.BindingName,
  localName: string,
): boolean {
  if (ts.isIdentifier(bindingName)) return bindingName.text === localName;
  return bindingName.elements.some((element) =>
    ts.isBindingElement(element)
      ? bindingNameContains(element.name, localName)
      : false,
  );
}

function localFunctionName(node: FunctionNode): string | undefined {
  if (ts.isFunctionDeclaration(node)) return node.name?.text;
  if (
    (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) &&
    ts.isVariableDeclaration(node.parent) &&
    ts.isIdentifier(node.parent.name)
  ) {
    return node.parent.name.text;
  }
  return undefined;
}

function localFunctionScope(node: FunctionNode): ts.Node | undefined {
  let current: ts.Node | undefined = node.parent;
  while (current && !ts.isBlock(current) && !ts.isSourceFile(current)) {
    current = current.parent;
  }
  return current;
}
