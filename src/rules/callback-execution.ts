import * as ts from 'typescript';
import {
  hasPotentialWriteInScope,
  hasTopLevelBinding,
  isShadowedAtNode,
  isShadowedBeforeScope,
} from '../core/scope-analysis.js';
import { resolveLocalCallback } from '../core/callback-resolution.js';
import type { Framework } from '../core/types.js';
import { isFunctionNode, type FunctionNode } from './ast-functions.js';
import { isLocallyReachable } from './source-flow.js';

const ARRAY_CALLBACK_METHODS = new Set([
  'every',
  'filter',
  'find',
  'findIndex',
  'findLast',
  'findLastIndex',
  'flatMap',
  'forEach',
  'map',
  'reduce',
  'reduceRight',
  'some',
]);

const PROMISE_CALLBACK_METHODS = new Set(['catch', 'finally', 'then']);

export function isExecutableCallback(
  node: FunctionNode,
  rootCallback: FunctionNode | undefined,
  framework?: Framework,
  expectBindings?: readonly string[],
): boolean {
  let current: ts.Node = node;
  while (ts.isParenthesizedExpression(current.parent)) {
    current = current.parent;
  }

  const parent = current.parent;
  if (!ts.isCallExpression(parent)) return false;
  if (parent.expression === current) return true;
  if (
    (!ts.isArrowFunction(current) && !ts.isFunctionExpression(current)) ||
    !parent.arguments.includes(current)
  ) {
    return false;
  }

  if (localHelperCallbackInvocation(current, parent) === 'guaranteed') {
    return true;
  }

  if (framework === 'playwright' && isToPassCallback(current, expectBindings)) {
    return true;
  }

  if (isFastCheckPropertyCallback(current)) return true;

  if (!ts.isPropertyAccessExpression(parent.expression)) return false;

  const methodName = parent.expression.name.text;
  if (ARRAY_CALLBACK_METHODS.has(methodName)) {
    return isGuaranteedArrayCallback(current, parent, methodName);
  }
  if (PROMISE_CALLBACK_METHODS.has(methodName)) {
    return isGuaranteedPromiseCallback(
      current,
      parent,
      methodName,
      rootCallback,
    );
  }
  if (methodName === 'poll') {
    return (
      (framework === 'vitest' || framework === 'playwright') &&
      parent.arguments[0] === current &&
      isExpectReference(parent.expression.expression, expectBindings)
    );
  }

  return false;
}

type CallbackInvocation = 'guaranteed' | 'uncertain' | 'not-invoked';

export function isUncertainLocalHelperCallback(
  callback: FunctionNode,
): boolean {
  let current: ts.Node = callback;
  while (ts.isParenthesizedExpression(current.parent)) {
    current = current.parent;
  }
  const parent = current.parent;
  return (
    ts.isCallExpression(parent) &&
    parent.arguments.includes(current as ts.Expression) &&
    localHelperCallbackInvocation(current, parent) === 'uncertain'
  );
}

export function isOpaqueCallCallback(callback: FunctionNode): boolean {
  const callSite = opaqueCallSiteForCallback(callback);
  if (!callSite) return false;
  const { call, directArgument, expression } = callSite;

  if (
    directArgument &&
    (isKnownZeroRunFastCheckPropertyCallback(callback) ||
      isDefinitelyEmptyArrayCallback(expression, call) ||
      isKnownUnselectedPromiseCallback(expression, call))
  ) {
    return false;
  }

  if (
    directArgument &&
    ts.isIdentifier(call.expression) &&
    resolveLocalCallback(call.expression.text, call, call.getSourceFile())
  ) {
    return false;
  }

  return true;
}

function opaqueCallSiteForCallback(callback: FunctionNode):
  | {
      readonly call: ts.CallExpression;
      readonly directArgument: boolean;
      readonly expression: ts.Expression;
    }
  | undefined {
  let current: ts.Node = callback;
  while (ts.isParenthesizedExpression(current.parent)) {
    current = current.parent;
  }

  const parent = current.parent;
  if (
    ts.isCallExpression(parent) &&
    parent.arguments.includes(current as ts.Expression)
  ) {
    return {
      call: parent,
      directArgument: true,
      expression: current as ts.Expression,
    };
  }

  let objectLiteral: ts.ObjectLiteralExpression | undefined;
  if (ts.isMethodDeclaration(current) && ts.isObjectLiteralExpression(parent)) {
    objectLiteral = parent;
  } else if (
    ts.isPropertyAssignment(parent) &&
    parent.initializer === current &&
    ts.isObjectLiteralExpression(parent.parent)
  ) {
    objectLiteral = parent.parent;
  }

  if (!objectLiteral) return undefined;
  const call = objectLiteral.parent;
  if (!ts.isCallExpression(call) || !call.arguments.includes(objectLiteral)) {
    return undefined;
  }

  return { call, directArgument: false, expression: current as ts.Expression };
}

function localHelperCallbackInvocation(
  callback: ts.Node,
  call: ts.CallExpression,
): CallbackInvocation {
  if (!ts.isIdentifier(call.expression)) return 'not-invoked';

  const helper = resolveLocalCallback(
    call.expression.text,
    call,
    call.getSourceFile(),
  );
  if (!helper || !('body' in helper) || !helper.body) return 'not-invoked';
  const helperCallback = helper;
  const callbackBody = helper.body;

  const argumentIndex = call.arguments.indexOf(callback as ts.Expression);
  const parameter = helper.parameters[argumentIndex];
  if (
    argumentIndex < 0 ||
    !parameter ||
    parameter.dotDotDotToken ||
    !ts.isIdentifier(parameter.name)
  ) {
    return 'not-invoked';
  }
  const parameterName = parameter.name.text;
  const rewrittenInParameters = helperCallback.parameters
    .slice(argumentIndex + 1)
    .some((laterParameter) =>
      hasPotentialWriteInScope(laterParameter, parameterName, parameter),
    );

  let guaranteed = false;
  let possible = false;

  function inspect(node: ts.Node, conditional: boolean): void {
    if (guaranteed) return;
    if (node !== callbackBody && isFunctionNode(node)) return;
    // 不将静态不可达的参数调用视为回调执行证据。
    if (!isLocallyReachable(node, callbackBody)) return;

    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === parameterName &&
      !isShadowedBeforeScope(node.expression, parameterName, helperCallback)
    ) {
      // 参数在调用前可能被改写时，不能证明调用的是传入的原始回调。
      const rewritten =
        rewrittenInParameters ||
        hasPotentialWriteInScope(callbackBody, parameterName, parameter, node);
      if (!conditional && !node.questionDotToken && !rewritten)
        guaranteed = true;
      else possible = true;
      return;
    }

    if (ts.isIfStatement(node) || ts.isSwitchStatement(node)) {
      ts.forEachChild(node, (child) => inspect(child, true));
      return;
    }

    if (
      ts.isForStatement(node) ||
      ts.isForInStatement(node) ||
      ts.isForOfStatement(node) ||
      ts.isWhileStatement(node) ||
      ts.isDoStatement(node) ||
      ts.isConditionalExpression(node)
    ) {
      ts.forEachChild(node, (child) => inspect(child, true));
      return;
    }

    if (ts.isTryStatement(node)) {
      inspect(node.tryBlock, conditional);
      if (node.catchClause) inspect(node.catchClause, true);
      if (node.finallyBlock) inspect(node.finallyBlock, true);
      return;
    }

    if (
      ts.isBinaryExpression(node) &&
      (node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ||
        node.operatorToken.kind === ts.SyntaxKind.BarBarToken ||
        node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken)
    ) {
      inspect(node.left, conditional);
      inspect(node.right, true);
      return;
    }

    if (ts.isBlock(node) || ts.isCaseOrDefaultClause(node)) {
      if (ts.isCaseClause(node)) {
        inspect(node.expression, conditional);
      }
      let statementConditional = conditional;
      for (const statement of node.statements) {
        inspect(statement, statementConditional);
        if (statementMayExitEarly(statement)) {
          statementConditional = true;
        }
      }
      return;
    }

    ts.forEachChild(node, (child) => inspect(child, conditional));
  }

  inspect(callbackBody, false);
  if (guaranteed) return 'guaranteed';
  return possible ? 'uncertain' : 'not-invoked';
}

function statementMayExitEarly(statement: ts.Statement): boolean {
  let found = false;
  function visit(node: ts.Node, inLoop: boolean, inSwitch: boolean): void {
    if (found || ts.isFunctionLike(node)) return;
    if (ts.isReturnStatement(node) || ts.isThrowStatement(node)) {
      found = true;
      return;
    }
    if (ts.isBreakStatement(node)) {
      if (node.label || (!inLoop && !inSwitch)) {
        found = true;
      }
      return;
    }
    if (ts.isContinueStatement(node)) {
      if (node.label || !inLoop) {
        found = true;
      }
      return;
    }
    const nextInLoop =
      inLoop ||
      ts.isForStatement(node) ||
      ts.isForInStatement(node) ||
      ts.isForOfStatement(node) ||
      ts.isWhileStatement(node) ||
      ts.isDoStatement(node);
    const nextInSwitch = inSwitch || ts.isSwitchStatement(node);
    ts.forEachChild(node, (child) => visit(child, nextInLoop, nextInSwitch));
  }
  visit(statement, false, false);
  return found;
}

function isFastCheckPropertyCallback(callback: ts.Node): boolean {
  const assertCall = fastCheckPropertyAssertionCall(callback);
  return assertCall !== undefined && hasPositiveFastCheckRunCount(assertCall);
}

function isKnownZeroRunFastCheckPropertyCallback(callback: ts.Node): boolean {
  const assertCall = fastCheckPropertyAssertionCall(callback);
  return assertCall !== undefined && hasZeroFastCheckRunCount(assertCall);
}

function fastCheckPropertyAssertionCall(
  callback: ts.Node,
): ts.CallExpression | undefined {
  if (
    (!ts.isArrowFunction(callback) && !ts.isFunctionExpression(callback)) ||
    !ts.isCallExpression(callback.parent) ||
    callback.parent.arguments.at(-1) !== callback
  ) {
    return undefined;
  }

  const propertyCall = callback.parent;
  if (
    !ts.isPropertyAccessExpression(propertyCall.expression) ||
    propertyCall.expression.name.text !== 'property' ||
    !ts.isIdentifier(propertyCall.expression.expression)
  ) {
    return undefined;
  }

  const fastCheckName = propertyCall.expression.expression.text;
  const assertCall = propertyCall.parent;
  if (
    !ts.isCallExpression(assertCall) ||
    assertCall.arguments[0] !== propertyCall ||
    !ts.isPropertyAccessExpression(assertCall.expression) ||
    assertCall.expression.name.text !== 'assert' ||
    !ts.isIdentifier(assertCall.expression.expression) ||
    assertCall.expression.expression.text !== fastCheckName
  ) {
    return undefined;
  }

  const sourceFile = callback.getSourceFile();
  if (
    !isFastCheckImport(sourceFile, fastCheckName) ||
    isShadowedAtNode(propertyCall.expression.expression, fastCheckName) ||
    hasPotentialWriteInScope(sourceFile, fastCheckName, assertCall, assertCall)
  ) {
    return undefined;
  }

  return assertCall;
}

function isFastCheckImport(
  sourceFile: ts.SourceFile,
  localName: string,
): boolean {
  return sourceFile.statements.some((statement) => {
    if (
      !ts.isImportDeclaration(statement) ||
      !ts.isStringLiteral(statement.moduleSpecifier) ||
      statement.moduleSpecifier.text !== 'fast-check' ||
      !statement.importClause ||
      statement.importClause.isTypeOnly
    ) {
      return false;
    }

    const clause = statement.importClause;
    return (
      clause.name?.text === localName ||
      (clause.namedBindings !== undefined &&
        ts.isNamespaceImport(clause.namedBindings) &&
        clause.namedBindings.name.text === localName)
    );
  });
}

function hasPositiveFastCheckRunCount(assertCall: ts.CallExpression): boolean {
  if (assertCall.arguments.length === 1) return true;
  if (assertCall.arguments.length !== 2) return false;

  const options = unwrapExpression(assertCall.arguments[1]!);
  if (!ts.isObjectLiteralExpression(options)) return false;

  if (options.properties.some(ts.isSpreadAssignment)) return false;

  const runCountProperties = options.properties.filter((property) => {
    if (
      !('name' in property) ||
      !property.name ||
      ts.isComputedPropertyName(property.name)
    ) {
      return false;
    }
    return staticPropertyName(property.name) === 'numRuns';
  });
  if (runCountProperties.length > 1) return false;
  if (
    options.properties.some(
      (property) =>
        'name' in property &&
        property.name !== undefined &&
        ts.isComputedPropertyName(property.name),
    )
  ) {
    return false;
  }
  if (runCountProperties.length === 0) return true;

  const property = runCountProperties[0];
  if (!property || !ts.isPropertyAssignment(property)) return false;
  const value = unwrapExpression(property.initializer);
  if (!ts.isNumericLiteral(value)) return false;
  const runCount = Number(value.text);
  return Number.isSafeInteger(runCount) && runCount > 0;
}

function hasZeroFastCheckRunCount(assertCall: ts.CallExpression): boolean {
  if (assertCall.arguments.length !== 2) return false;

  const options = unwrapExpression(assertCall.arguments[1]!);
  if (
    !ts.isObjectLiteralExpression(options) ||
    options.properties.some(
      (property) =>
        ts.isSpreadAssignment(property) ||
        ('name' in property &&
          property.name !== undefined &&
          ts.isComputedPropertyName(property.name)),
    )
  ) {
    return false;
  }

  const runCountProperties = options.properties.filter(
    (property) =>
      'name' in property &&
      property.name !== undefined &&
      staticPropertyName(property.name) === 'numRuns',
  );
  if (runCountProperties.length !== 1) return false;

  const property = runCountProperties[0];
  if (!property || !ts.isPropertyAssignment(property)) return false;
  const value = unwrapExpression(property.initializer);
  return ts.isNumericLiteral(value) && Number(value.text) === 0;
}

function staticPropertyName(name: ts.PropertyName): string | undefined {
  if (ts.isIdentifier(name) || ts.isStringLiteralLike(name)) return name.text;
  return undefined;
}

export function isUncertainArrayCallback(callback: FunctionNode): boolean {
  let current: ts.Node = callback;
  while (ts.isParenthesizedExpression(current.parent)) current = current.parent;
  const call = current.parent;
  if (
    !ts.isCallExpression(call) ||
    call.arguments[0] !== current ||
    !ts.isPropertyAccessExpression(call.expression) ||
    !ARRAY_CALLBACK_METHODS.has(call.expression.name.text)
  ) {
    return false;
  }

  const receiver = unwrapExpression(call.expression.expression);
  if (!ts.isArrayLiteralExpression(receiver)) return true;
  return receiver.elements.some((element) => !ts.isOmittedExpression(element));
}

function isDefinitelyEmptyArrayCallback(
  callback: ts.Node,
  call: ts.CallExpression,
): boolean {
  if (
    call.arguments[0] !== callback ||
    !ts.isPropertyAccessExpression(call.expression) ||
    !ARRAY_CALLBACK_METHODS.has(call.expression.name.text)
  ) {
    return false;
  }

  const receiver = unwrapExpression(call.expression.expression);
  return (
    ts.isArrayLiteralExpression(receiver) &&
    receiver.elements.every(ts.isOmittedExpression)
  );
}

function isGuaranteedArrayCallback(
  callback: ts.Node,
  call: ts.CallExpression,
  methodName: string,
): boolean {
  if (call.arguments[0] !== callback) return false;

  if (!ts.isPropertyAccessExpression(call.expression)) return false;
  const receiver = unwrapExpression(call.expression.expression);
  if (!ts.isArrayLiteralExpression(receiver)) return false;
  const definitelyPresentElements = receiver.elements.filter(
    (element) =>
      !ts.isOmittedExpression(element) && !ts.isSpreadElement(element),
  ).length;

  if (methodName === 'reduce' || methodName === 'reduceRight') {
    return call.arguments.length > 1
      ? definitelyPresentElements > 0
      : definitelyPresentElements > 1;
  }

  return definitelyPresentElements > 0;
}

function isGuaranteedPromiseCallback(
  callback: ts.Node,
  call: ts.CallExpression,
  methodName: string,
  rootCallback: FunctionNode | undefined,
): boolean {
  const callbackIndex = call.arguments.indexOf(callback as ts.Expression);
  if (!ts.isPropertyAccessExpression(call.expression)) return false;
  const receiver = unwrapExpression(call.expression.expression);
  const settlement = ts.isCallExpression(receiver)
    ? promiseSettlement(receiver)
    : undefined;
  if (!settlement) return false;

  return (
    promiseCallbackPositionMatches(settlement, callbackIndex, methodName) &&
    isAwaitedOrReturnedByTest(call, rootCallback)
  );
}

function isKnownUnselectedPromiseCallback(
  callback: ts.Node,
  call: ts.CallExpression,
): boolean {
  if (!ts.isPropertyAccessExpression(call.expression)) return false;
  const methodName = call.expression.name.text;
  if (!PROMISE_CALLBACK_METHODS.has(methodName)) return false;

  const callbackIndex = call.arguments.indexOf(callback as ts.Expression);
  const receiver = unwrapExpression(call.expression.expression);
  const settlement = ts.isCallExpression(receiver)
    ? promiseSettlement(receiver)
    : undefined;
  return (
    settlement !== undefined &&
    settlement !== 'unknown' &&
    !promiseCallbackPositionMatches(settlement, callbackIndex, methodName)
  );
}

function promiseCallbackPositionMatches(
  settlement: PromiseSettlement,
  callbackIndex: number,
  methodName: string,
): boolean {
  if (settlement === 'unknown') return false;
  return (
    (methodName === 'then' &&
      ((settlement === 'fulfilled' && callbackIndex === 0) ||
        (settlement === 'rejected' && callbackIndex === 1))) ||
    (methodName === 'catch' &&
      settlement === 'rejected' &&
      callbackIndex === 0) ||
    (methodName === 'finally' && callbackIndex === 0)
  );
}

type PromiseSettlement = 'fulfilled' | 'rejected' | 'unknown';

function promiseSettlement(
  call: ts.CallExpression,
): PromiseSettlement | undefined {
  if (!ts.isPropertyAccessExpression(call.expression)) return undefined;

  const methodName = call.expression.name.text;
  const receiver = unwrapExpression(call.expression.expression);
  if (
    ts.isIdentifier(receiver) &&
    receiver.text === 'Promise' &&
    !hasTopLevelBinding(call.getSourceFile(), 'Promise') &&
    !isShadowedAtNode(receiver, 'Promise')
  ) {
    const factoryName = methodName;
    if (
      factoryName === 'resolve' &&
      (call.arguments.length === 0 ||
        (call.arguments.length === 1 && isPrimitiveLiteral(call.arguments[0]!)))
    ) {
      return 'fulfilled';
    }
    if (
      factoryName === 'reject' &&
      call.arguments.length === 1 &&
      isPrimitiveLiteral(call.arguments[0]!)
    ) {
      return 'rejected';
    }
    return undefined;
  }

  if (!ts.isCallExpression(receiver)) return undefined;
  const priorSettlement = promiseSettlement(receiver);
  if (!priorSettlement) return undefined;
  if (priorSettlement === 'unknown') return 'unknown';
  if (methodName === 'catch' && priorSettlement === 'fulfilled') {
    return 'fulfilled';
  }

  const callbackIndex =
    methodName === 'then'
      ? priorSettlement === 'fulfilled'
        ? 0
        : 1
      : methodName === 'catch'
        ? priorSettlement === 'rejected'
          ? 0
          : -1
        : methodName === 'finally'
          ? 0
          : -1;
  if (callbackIndex < 0) return undefined;

  const callback = call.arguments[callbackIndex];
  if (!callback || isDefinitelyNonFunction(callback)) return priorSettlement;
  if (!isFunctionNode(callback)) return 'unknown';

  if (methodName === 'finally') {
    return callbackReturnsNormally(callback) ? priorSettlement : 'unknown';
  }
  return callbackReturnsPrimitive(callback) ? 'fulfilled' : 'unknown';
}

function isDefinitelyNonFunction(expression: ts.Expression): boolean {
  if (isPrimitiveLiteral(expression)) return true;
  return (
    ts.isIdentifier(expression) &&
    expression.text === 'undefined' &&
    !hasTopLevelBinding(expression.getSourceFile(), 'undefined') &&
    !isShadowedAtNode(expression, 'undefined')
  );
}

function callbackReturnsNormally(callback: FunctionNode): boolean {
  if (!('body' in callback) || !callback.body) return false;
  if (!ts.isBlock(callback.body))
    return isPrimitiveLiteral(unwrapExpression(callback.body));
  if (callback.body.statements.length === 0) return true;
  if (
    callback.body.statements.length === 1 &&
    ts.isReturnStatement(callback.body.statements[0]!)
  ) {
    const expression = callback.body.statements[0]!.expression;
    return expression === undefined || isPrimitiveLiteral(expression);
  }
  return false;
}

function callbackReturnsPrimitive(callback: FunctionNode): boolean {
  if (!('body' in callback) || !callback.body) return false;
  if (!ts.isBlock(callback.body)) {
    return isPrimitiveLiteral(unwrapExpression(callback.body));
  }
  if (callback.body.statements.length === 0) return true;
  if (
    callback.body.statements.length === 1 &&
    ts.isReturnStatement(callback.body.statements[0]!)
  ) {
    const expression = callback.body.statements[0]!.expression;
    return expression === undefined || isPrimitiveLiteral(expression);
  }
  return false;
}

function isAwaitedOrReturnedByTest(
  call: ts.CallExpression,
  rootCallback: FunctionNode | undefined,
): boolean {
  let current: ts.Expression = call;
  while (true) {
    const parent = current.parent;
    if (
      ts.isPropertyAccessExpression(parent) &&
      parent.expression === current
    ) {
      current = parent;
      continue;
    }
    if (ts.isCallExpression(parent) && parent.expression === current) {
      current = parent;
      continue;
    }
    if (ts.isAwaitExpression(parent) && parent.expression === current) {
      return true;
    }
    if (ts.isReturnStatement(parent) && parent.expression === current) {
      let owner: ts.Node | undefined = parent.parent;
      while (owner && !isFunctionNode(owner)) owner = owner.parent;
      return owner === rootCallback;
    }
    if (
      isFunctionNode(parent) &&
      parent === rootCallback &&
      'body' in parent &&
      parent.body === current
    ) {
      return true;
    }
    return false;
  }
}

function isToPassCallback(
  callback: ts.Node,
  expectBindings: readonly string[] | undefined,
): boolean {
  const factory = callback.parent;
  if (
    !ts.isCallExpression(factory) ||
    factory.arguments[0] !== callback ||
    !isExpectReference(factory.expression, expectBindings)
  ) {
    return false;
  }

  const matcher = factory.parent;
  return (
    ts.isPropertyAccessExpression(matcher) &&
    matcher.expression === factory &&
    matcher.name.text === 'toPass' &&
    ts.isCallExpression(matcher.parent) &&
    matcher.parent.expression === matcher
  );
}

function isExpectReference(
  expression: ts.Expression,
  expectBindings: readonly string[] | undefined,
): boolean {
  if (!ts.isIdentifier(expression)) return false;
  const name = expression.text;
  return (
    (expectBindings === undefined
      ? name === 'expect'
      : expectBindings.includes(name)) && !isShadowedAtNode(expression, name)
  );
}

function isPrimitiveLiteral(expression: ts.Expression): boolean {
  return (
    ts.isStringLiteralLike(expression) ||
    ts.isNumericLiteral(expression) ||
    expression.kind === ts.SyntaxKind.TrueKeyword ||
    expression.kind === ts.SyntaxKind.FalseKeyword ||
    expression.kind === ts.SyntaxKind.NullKeyword
  );
}

function unwrapExpression(expression: ts.Expression): ts.Expression {
  let current = expression;
  while (
    ts.isParenthesizedExpression(current) ||
    ts.isTypeAssertionExpression(current) ||
    ts.isAsExpression(current) ||
    ts.isSatisfiesExpression(current) ||
    ts.isNonNullExpression(current)
  ) {
    current = current.expression;
  }
  return current;
}
