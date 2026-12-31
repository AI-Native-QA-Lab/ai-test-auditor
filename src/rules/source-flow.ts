import * as ts from 'typescript';
import {
  hasPropertyWriteBefore,
  hasPotentialWriteInScope,
  hasTopLevelBinding,
  isShadowedAtNode,
} from '../core/scope-analysis.js';

export function isLocallyReachable(node: ts.Node, boundary?: ts.Node): boolean {
  let current = node;
  while (current !== boundary) {
    const parent = current.parent;
    if (!parent || ts.isFunctionLike(parent)) return boundary === undefined;
    if (
      ts.isBlock(parent) ||
      ts.isSourceFile(parent) ||
      (ts.isCaseOrDefaultClause(parent) &&
        (!ts.isCaseClause(parent) || current !== parent.expression))
    ) {
      for (const statement of parent.statements) {
        if (statement === current) break;
        if (isAbruptStatement(statement)) return false;
      }
    }
    if (isExcludedBranch(parent, current)) return false;
    current = parent;
  }
  return true;
}

export function finallyMayOverrideFailure(statement: ts.TryStatement): boolean {
  if (!statement.finallyBlock) return false;
  let found = false;
  function visit(node: ts.Node): void {
    if (found || ts.isFunctionLike(node)) return;
    if (ts.isStatement(node) && isAbruptStatement(node)) {
      found = true;
      return;
    }
    ts.forEachChild(node, visit);
  }
  visit(statement.finallyBlock);
  return found;
}

export function catchesAssertion(
  matcher: ts.CallExpression,
  clause: ts.CatchClause,
  requiresAwait: boolean,
): boolean {
  const statement = clause.parent;
  if (
    !ts.isTryStatement(statement) ||
    finallyMayOverrideFailure(statement) ||
    !isLocallyReachable(matcher, statement.tryBlock)
  )
    return false;

  let current: ts.Node = matcher;
  let expression: ts.Expression = matcher;
  while (
    ts.isParenthesizedExpression(expression.parent) ||
    ts.isAsExpression(expression.parent) ||
    ts.isTypeAssertionExpression(expression.parent) ||
    ts.isNonNullExpression(expression.parent)
  )
    expression = expression.parent;
  const awaited = ts.isAwaitExpression(expression.parent);
  while (current !== statement.tryBlock) {
    const parent = current.parent;
    if (!parent) return false;
    if (ts.isTryStatement(parent)) {
      if (current === parent.tryBlock && parent.catchClause) return false;
      if (finallyMayOverrideFailure(parent)) return false;
    }
    current = parent;
  }
  return !requiresAwait || awaited;
}

export function isConsoleLoggingStatement(statement: ts.Statement): boolean {
  if (
    !ts.isExpressionStatement(statement) ||
    !ts.isCallExpression(statement.expression) ||
    !ts.isPropertyAccessExpression(statement.expression.expression)
  )
    return false;
  const expression = statement.expression.expression;
  const receiver = expression.expression;
  return (
    ts.isIdentifier(receiver) &&
    receiver.text === 'console' &&
    !isShadowedAtNode(receiver, 'console') &&
    !hasTopLevelBinding(receiver.getSourceFile(), 'console') &&
    !hasPotentialWriteInScope(
      receiver.getSourceFile(),
      'console',
      receiver,
      receiver,
    ) &&
    !hasPropertyWriteBefore(
      receiver.getSourceFile(),
      'console',
      expression.name.text,
      receiver,
    ) &&
    ['debug', 'error', 'info', 'log', 'warn'].includes(expression.name.text)
  );
}

function booleanLiteral(expression: ts.Expression): boolean | undefined {
  while (ts.isParenthesizedExpression(expression))
    expression = expression.expression;
  if (expression.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (expression.kind === ts.SyntaxKind.FalseKeyword) return false;
  return undefined;
}

export function isExcludedBranch(parent: ts.Node, child: ts.Node): boolean {
  // 常量 false 循环不进入循环体或更新表达式；初始化和条件仍会执行。
  if (ts.isWhileStatement(parent)) {
    return (
      child === parent.statement && booleanLiteral(parent.expression) === false
    );
  }
  if (ts.isForStatement(parent)) {
    return (
      parent.condition !== undefined &&
      booleanLiteral(parent.condition) === false &&
      (child === parent.statement || child === parent.incrementor)
    );
  }
  if (ts.isIfStatement(parent)) {
    const condition = booleanLiteral(parent.expression);
    return (
      (condition === false && child === parent.thenStatement) ||
      (condition === true && child === parent.elseStatement)
    );
  }
  if (ts.isConditionalExpression(parent)) {
    const condition = booleanLiteral(parent.condition);
    return (
      (condition === false && child === parent.whenTrue) ||
      (condition === true && child === parent.whenFalse)
    );
  }
  if (ts.isBinaryExpression(parent) && child === parent.right) {
    if (parent.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken) {
      let left = parent.left;
      while (ts.isParenthesizedExpression(left)) left = left.expression;
      // 非空基本字面量即使是假值，也不会执行空值合并运算符的右侧。
      return (
        booleanLiteral(left) !== undefined ||
        ts.isNumericLiteral(left) ||
        ts.isBigIntLiteral(left) ||
        ts.isStringLiteralLike(left)
      );
    }
    const left = booleanLiteral(parent.left);
    return (
      (left === false &&
        parent.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) ||
      (left === true && parent.operatorToken.kind === ts.SyntaxKind.BarBarToken)
    );
  }
  return false;
}

export function isAbruptStatement(statement: ts.Statement): boolean {
  return (
    ts.isReturnStatement(statement) ||
    ts.isThrowStatement(statement) ||
    ts.isBreakStatement(statement) ||
    ts.isContinueStatement(statement)
  );
}
