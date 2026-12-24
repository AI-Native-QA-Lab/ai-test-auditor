import * as ts from 'typescript';
import {
  testCallbackArgumentFor,
  type TestCallback,
} from './callback-resolution.js';
import {
  hasPotentialWriteInScope,
  hasTopLevelBinding,
  isShadowedAtNode,
  isShadowedBeforeScope,
} from './scope-analysis.js';

export function nodeTestRegistrationFor(
  call: ts.CallExpression,
  sourceFile: ts.SourceFile,
): { readonly name: string; readonly callback: TestCallback } | undefined {
  const args = call.arguments;
  const first = args[0];
  if (!first || args.length > 3) return undefined;

  let name: string | undefined;
  let callbackArgument: ts.Expression | undefined;
  if (ts.isStringLiteralLike(first) || ts.isTemplateExpression(first)) {
    name = ts.isStringLiteralLike(first)
      ? first.text
      : first.getText(sourceFile);
    if (args.length === 3 && !isNodeOptions(args[1]!, call, sourceFile))
      return undefined;
    callbackArgument = args.length >= 2 ? args[args.length - 1] : undefined;
  } else if (args.length === 1) {
    callbackArgument = first;
  } else if (
    ts.isIdentifier(first) &&
    first.text === 'undefined' &&
    !hasTopLevelBinding(sourceFile, 'undefined') &&
    !isShadowedAtNode(first, 'undefined')
  ) {
    if (args.length === 3 && !isNodeOptions(args[1]!, call, sourceFile))
      return undefined;
    callbackArgument = args[args.length - 1];
  } else if (args.length === 2 && isNodeOptions(first, call, sourceFile)) {
    callbackArgument = args[args.length - 1];
  } else {
    return undefined;
  }

  const callback = callbackArgument
    ? testCallbackArgumentFor(callbackArgument, call, sourceFile)
    : undefined;
  if (!callback) return undefined;
  return { name: name || callbackName(callback), callback };
}

function isNodeOptions(
  expression: ts.Expression,
  call: ts.CallExpression,
  sourceFile: ts.SourceFile,
): boolean {
  const value = unwrap(expression);
  if (ts.isObjectLiteralExpression(value)) return true;
  if (!ts.isIdentifier(value)) return false;
  if (value.text === 'undefined') {
    return (
      !hasTopLevelBinding(sourceFile, value.text) &&
      !isShadowedAtNode(value, value.text)
    );
  }
  let scope: ts.Node | undefined = call.parent;
  while (scope) {
    if (ts.isBlock(scope) || ts.isSourceFile(scope)) {
      for (const statement of scope.statements) {
        if (!ts.isVariableStatement(statement)) continue;
        for (const declaration of statement.declarationList.declarations) {
          if (
            !ts.isIdentifier(declaration.name) ||
            declaration.name.text !== value.text
          )
            continue;
          return (
            (statement.declarationList.flags & ts.NodeFlags.Const) !== 0 &&
            declaration.initializer !== undefined &&
            ts.isObjectLiteralExpression(unwrap(declaration.initializer)) &&
            declaration.getStart(sourceFile) < call.getStart(sourceFile) &&
            !isShadowedBeforeScope(value, value.text, scope) &&
            !hasPotentialWriteInScope(scope, value.text, declaration, call)
          );
        }
      }
    }
    scope = scope.parent;
  }
  return false;
}

function unwrap(expression: ts.Expression): ts.Expression {
  let current = expression;
  while (
    ts.isParenthesizedExpression(current) ||
    ts.isAsExpression(current) ||
    ts.isTypeAssertionExpression(current) ||
    ts.isSatisfiesExpression(current) ||
    ts.isNonNullExpression(current)
  )
    current = current.expression;
  return current;
}

function callbackName(callback: TestCallback): string {
  if (!ts.isArrowFunction(callback) && callback.name) return callback.name.text;
  let current: ts.Node = callback;
  while (
    ts.isParenthesizedExpression(current.parent) ||
    ts.isAsExpression(current.parent) ||
    ts.isTypeAssertionExpression(current.parent) ||
    ts.isSatisfiesExpression(current.parent) ||
    ts.isNonNullExpression(current.parent)
  )
    current = current.parent;
  const parent = current.parent;
  return ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)
    ? parent.name.text
    : '<anonymous>';
}
