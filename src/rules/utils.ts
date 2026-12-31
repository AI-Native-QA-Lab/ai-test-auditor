import * as ts from 'typescript';
import {
  visitExecutableNodes,
  type ExecutableTraversal,
} from './ast-traversal.js';
import { resolveLocalCallback } from '../core/callback-resolution.js';
import {
  isNodeComparisonMethod,
  nodeAssertionName,
} from '../core/native-assertions.js';
import { isShadowedAtNode } from '../core/scope-analysis.js';
import type {
  Classification,
  Confidence,
  Finding,
  Framework,
  NativeAssertionBinding,
  Severity,
  TestCase,
} from '../core/types.js';

export interface Assertion {
  readonly matcher: ts.CallExpression;
  readonly expected: ts.Expression | undefined;
  readonly actual: ts.Expression;
  readonly matcherName: string;
  readonly isNegated: boolean;
  readonly isSoft: boolean;
  readonly isPolled: boolean;
  readonly pollResultKnown: boolean;
  readonly hasPromiseModifier: boolean;
}

interface ExpectFactoryCall {
  readonly actual: ts.Expression | undefined;
  readonly isSoft: boolean;
  readonly isPolled: boolean;
  readonly pollResultKnown: boolean;
}

export function sourceFileFor(testCase: TestCase): ts.SourceFile {
  if (testCase.analysisContext?.sourceFile)
    return testCase.analysisContext.sourceFile;
  const source = testCase.analysisContext?.source ?? testCase.source;
  const scriptKind = testCase.filePath.endsWith('.tsx')
    ? ts.ScriptKind.TSX
    : testCase.filePath.endsWith('.js')
      ? ts.ScriptKind.JS
      : ts.ScriptKind.TS;

  return ts.createSourceFile(
    testCase.filePath,
    source,
    ts.ScriptTarget.Latest,
    true,
    scriptKind,
  );
}

export function lineFor(testCase: TestCase, node: ts.Node): number {
  const sourceFile = node.getSourceFile();
  if (testCase.analysisContext) {
    const position = ts.isSourceFile(node)
      ? testCase.analysisContext.callbackStart
      : node.getStart(sourceFile);
    return sourceFile.getLineAndCharacterOfPosition(position).line + 1;
  }
  return (
    testCase.line +
    sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line
  );
}

export function isExpectReference(
  expression: ts.Expression,
  expectBindings?: readonly string[],
): boolean {
  if (!ts.isIdentifier(expression)) return false;
  const localName = expression.text;
  return (
    (expectBindings === undefined
      ? localName === 'expect'
      : expectBindings.includes(localName)) &&
    !isShadowedAtNode(expression, localName)
  );
}

export function expectCalls(
  sourceFile: ts.SourceFile,
  expectBindings?: readonly string[],
  framework?: Framework,
  rootCallbackStart?: number,
  visit: ExecutableTraversal = visitExecutableNodes,
): ts.CallExpression[] {
  const calls: ts.CallExpression[] = [];

  visit(
    sourceFile,
    (node) => {
      if (
        ts.isCallExpression(node) &&
        expectFactoryCall(node, expectBindings, framework)
      ) {
        calls.push(node);
      }
    },
    { expectBindings, framework, rootCallbackStart },
  );

  return calls;
}

export function nativeAssertionCalls(
  sourceFile: ts.SourceFile,
  framework: Framework = 'unknown',
  bindings: readonly NativeAssertionBinding[] = [],
  rootCallbackStart?: number,
  visit: ExecutableTraversal = visitExecutableNodes,
): ts.CallExpression[] {
  if (framework === 'playwright' || bindings.length === 0) return [];

  const calls: ts.CallExpression[] = [];
  visit(
    sourceFile,
    (node) => {
      if (!ts.isCallExpression(node)) return;
      if (nodeAssertionName(node, bindings)) calls.push(node);
    },
    { framework, rootCallbackStart },
  );
  return calls;
}

export function bareExpectCalls(
  sourceFile: ts.SourceFile,
  expectBindings?: readonly string[],
  framework?: Framework,
  rootCallbackStart?: number,
  visit: ExecutableTraversal = visitExecutableNodes,
): ts.CallExpression[] {
  return expectCalls(
    sourceFile,
    expectBindings,
    framework,
    rootCallbackStart,
    visit,
  ).filter((call) => {
    let expression: ts.Expression = call;
    while (
      ts.isParenthesizedExpression(expression.parent) ||
      ts.isAsExpression(expression.parent) ||
      ts.isTypeAssertionExpression(expression.parent) ||
      ts.isNonNullExpression(expression.parent) ||
      ts.isAwaitExpression(expression.parent) ||
      (ts.isPropertyAccessExpression(expression.parent) &&
        expression.parent.expression === expression &&
        ['not', 'resolves', 'rejects'].includes(expression.parent.name.text))
    )
      expression = expression.parent;
    const parent = expression.parent;
    if (ts.isExpressionStatement(parent) || ts.isVoidExpression(parent))
      return true;
    if (
      ts.isPropertyAccessExpression(call.expression) &&
      call.expression.name.text === 'poll'
    ) {
      let owner: ts.Node | undefined = call.parent;
      while (owner && !ts.isFunctionLike(owner)) owner = owner.parent;
      if (
        owner &&
        localHelperName(owner) &&
        isReturnedExpression(call, owner)
      ) {
        return !isReturnedPollFactoryUsedAsMatcher(
          call,
          sourceFile,
          expectBindings,
          framework,
          rootCallbackStart,
          visit,
        );
      }
    }
    return false;
  });
}

function isReturnedPollFactoryUsedAsMatcher(
  call: ts.CallExpression,
  sourceFile: ts.SourceFile,
  expectBindings: readonly string[] | undefined,
  framework: Framework | undefined,
  rootCallbackStart: number | undefined,
  visit: ExecutableTraversal,
): boolean {
  if (
    !ts.isPropertyAccessExpression(call.expression) ||
    call.expression.name.text !== 'poll' ||
    !isExpectReference(call.expression.expression, expectBindings)
  ) {
    return false;
  }

  let owner: ts.Node | undefined = call.parent;
  while (owner && !ts.isFunctionLike(owner)) owner = owner.parent;
  if (!owner || !isReturnedExpression(call, owner)) return false;

  const helperName = localHelperName(owner);
  if (!helperName) return false;

  const callSites: ts.CallExpression[] = [];
  visit(
    sourceFile,
    (node) => {
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === helperName &&
        resolveLocalCallback(helperName, node, sourceFile) === owner
      ) {
        callSites.push(node);
      }
    },
    { expectBindings, framework, rootCallbackStart },
  );

  return callSites.length > 0 && callSites.every(hasMatcherCallChain);
}

function isReturnedExpression(
  expression: ts.Expression,
  owner: ts.Node,
): boolean {
  let current: ts.Expression = expression;
  while (
    ts.isParenthesizedExpression(current.parent) ||
    ts.isAsExpression(current.parent) ||
    ts.isTypeAssertionExpression(current.parent) ||
    ts.isSatisfiesExpression(current.parent) ||
    ts.isNonNullExpression(current.parent)
  ) {
    current = current.parent;
  }

  const parent = current.parent;
  return (
    (ts.isReturnStatement(parent) && parent.expression === current) ||
    (ts.isFunctionLike(owner) && 'body' in owner && owner.body === current)
  );
}

function localHelperName(helper: ts.Node): string | undefined {
  if (ts.isFunctionDeclaration(helper)) return helper.name?.text;
  const declaration = helper.parent;
  if (
    ts.isVariableDeclaration(declaration) &&
    declaration.initializer === helper &&
    ts.isIdentifier(declaration.name)
  ) {
    return declaration.name.text;
  }
  return undefined;
}

function hasMatcherCallChain(call: ts.CallExpression): boolean {
  let current: ts.Expression = call;
  while (true) {
    const parent = current.parent;
    if (
      ts.isParenthesizedExpression(parent) ||
      (ts.isPropertyAccessExpression(parent) && parent.expression === current)
    ) {
      current = parent;
      continue;
    }
    return ts.isCallExpression(parent) && parent.expression === current;
  }
}

export function assertionCountGuards(
  sourceFile: ts.SourceFile,
  expectBindings?: readonly string[],
  rootCallbackStart?: number,
  visit: ExecutableTraversal = visitExecutableNodes,
): ts.CallExpression[] {
  const guards: ts.CallExpression[] = [];
  visit(
    sourceFile,
    (node) => {
      if (
        !ts.isCallExpression(node) ||
        !ts.isPropertyAccessExpression(node.expression) ||
        !isExpectReference(node.expression.expression, expectBindings)
      ) {
        return;
      }

      if (
        node.expression.name.text === 'assertions' ||
        node.expression.name.text === 'hasAssertions'
      ) {
        guards.push(node);
      }
    },
    { expectBindings, rootCallbackStart },
  );
  return guards;
}

export function assertions(
  sourceFile: ts.SourceFile,
  framework: Framework = 'unknown',
  bindings: readonly NativeAssertionBinding[] = [],
  expectBindings?: readonly string[],
  rootCallbackStart?: number,
  visit: ExecutableTraversal = visitExecutableNodes,
): Assertion[] {
  const found: Assertion[] = [];

  visit(
    sourceFile,
    (node) => {
      if (
        !ts.isCallExpression(node) ||
        !ts.isPropertyAccessExpression(node.expression)
      ) {
        return;
      }

      const assertion = expectAssertionForMatcher(
        node,
        expectBindings,
        framework,
      );
      if (assertion) found.push(assertion);
    },
    { expectBindings, framework, rootCallbackStart },
  );

  for (const matcher of nativeAssertionCalls(
    sourceFile,
    framework,
    bindings,
    rootCallbackStart,
    visit,
  )) {
    const matcherName = nodeAssertionName(matcher, bindings);
    if (!matcherName) continue;

    if (
      ['assert', 'ok'].includes(matcherName) &&
      matcher.arguments.length === 1
    ) {
      found.push({
        matcher,
        expected: undefined,
        actual: matcher.arguments[0]!,
        matcherName,
        isNegated: false,
        isSoft: false,
        isPolled: false,
        pollResultKnown: false,
        hasPromiseModifier: false,
      });
      continue;
    }

    if (!isNodeComparisonMethod(matcherName)) continue;

    const actual = matcher.arguments[0];
    const expected = matcher.arguments[1];
    if (!actual || !expected) continue;

    found.push({
      matcher,
      expected,
      actual,
      matcherName,
      isNegated: [
        'notEqual',
        'notStrictEqual',
        'notDeepEqual',
        'notDeepStrictEqual',
        'doesNotMatch',
      ].includes(matcherName),
      isSoft: false,
      isPolled: false,
      pollResultKnown: false,
      hasPromiseModifier: false,
    });
  }

  return found;
}

export function hasRecognizedAssertionCall(
  root: ts.Node,
  framework: Framework,
  bindings: readonly NativeAssertionBinding[] = [],
  expectBindings?: readonly string[],
): boolean {
  const importedAssertionLikeBindings = assertionLikeImportBindings(
    root.getSourceFile(),
  );
  return hasRecognizedCallInUncertainCallbacks(
    root,
    framework,
    expectBindings,
    (node) =>
      ts.isCallExpression(node) &&
      (Boolean(expectFactoryCall(node, expectBindings, framework)) ||
        (framework !== 'playwright' &&
          Boolean(nodeAssertionName(node, bindings))) ||
        isAssertionLikeImportedCall(node, importedAssertionLikeBindings)),
  );
}

export function hasRecognizedMatcherAssertion(
  root: ts.Node,
  framework: Framework,
  expectBindings?: readonly string[],
): boolean {
  const importedAssertionLikeBindings = assertionLikeImportBindings(
    root.getSourceFile(),
  );
  return hasRecognizedCallInUncertainCallbacks(
    root,
    framework,
    expectBindings,
    (node) =>
      ts.isCallExpression(node) &&
      (Boolean(expectAssertionForMatcher(node, expectBindings, framework)) ||
        isAssertionLikeImportedCall(node, importedAssertionLikeBindings)),
  );
}

export function hasImportedAssertionLikeCall(
  root: ts.Node,
  framework: Framework,
  expectBindings?: readonly string[],
  rootCallbackStart?: number,
  visit: ExecutableTraversal = visitExecutableNodes,
): boolean {
  const importedAssertionLikeBindings = assertionLikeImportBindings(
    root.getSourceFile(),
  );
  let found = false;
  visit(
    root,
    (node) => {
      if (
        ts.isCallExpression(node) &&
        isAssertionLikeImportedCall(node, importedAssertionLikeBindings)
      ) {
        found = true;
      }
    },
    { expectBindings, framework, rootCallbackStart },
  );
  return found;
}

interface AssertionLikeImports {
  readonly named: ReadonlyMap<string, string>;
  readonly namespaces: ReadonlySet<string>;
}

function assertionLikeImportBindings(
  sourceFile: ts.SourceFile,
): AssertionLikeImports {
  const named = new Map<string, string>();
  const namespaces = new Set<string>();

  for (const statement of sourceFile.statements) {
    if (
      !ts.isImportDeclaration(statement) ||
      !ts.isStringLiteral(statement.moduleSpecifier)
    ) {
      continue;
    }
    const clause = statement.importClause;
    if (!clause || clause.isTypeOnly) continue;
    if (clause.name && isAssertionLikeName(clause.name.text)) {
      named.set(clause.name.text, clause.name.text);
    }

    const bindings = clause.namedBindings;
    if (!bindings) continue;
    if (ts.isNamespaceImport(bindings)) {
      namespaces.add(bindings.name.text);
      continue;
    }
    for (const element of bindings.elements) {
      if (element.isTypeOnly) continue;
      const importedName = element.propertyName?.text ?? element.name.text;
      if (isAssertionLikeName(importedName)) {
        named.set(element.name.text, importedName);
      }
    }
  }

  return { named, namespaces };
}

function isAssertionLikeName(name: string): boolean {
  return /^(?:assert|expect|verify|check|validate)[A-Z_]/u.test(name);
}

function isAssertionLikeImportedCall(
  node: ts.CallExpression,
  imports: AssertionLikeImports,
): boolean {
  if (ts.isIdentifier(node.expression)) {
    const localName = node.expression.text;
    return imports.named.has(localName) && !isShadowedAtNode(node, localName);
  }
  if (
    !ts.isPropertyAccessExpression(node.expression) ||
    !ts.isIdentifier(node.expression.expression)
  ) {
    return false;
  }
  const namespace = node.expression.expression.text;
  return (
    imports.namespaces.has(namespace) &&
    isAssertionLikeName(node.expression.name.text) &&
    !isShadowedAtNode(node, namespace)
  );
}

function hasRecognizedCallInUncertainCallbacks(
  root: ts.Node,
  framework: Framework,
  expectBindings: readonly string[] | undefined,
  isRecognized: (node: ts.Node) => boolean,
): boolean {
  const pending = [root];
  const visited = new Set<ts.Node>();

  while (pending.length > 0) {
    const callback = pending.pop()!;
    if (visited.has(callback)) continue;
    visited.add(callback);

    let found = false;
    const uncertainCallbacks = visitExecutableNodes(
      callback,
      (node) => {
        if (isRecognized(node)) found = true;
      },
      { expectBindings, framework },
    );
    if (found) return true;
    pending.push(...uncertainCallbacks);
  }

  return false;
}

export function expectAssertionForMatcher(
  matcher: ts.CallExpression,
  expectBindings?: readonly string[],
  framework: Framework = 'unknown',
): Assertion | undefined {
  if (!ts.isPropertyAccessExpression(matcher.expression)) return undefined;

  let expression = unwrapAssertionExpression(matcher.expression.expression);
  let isNegated = false;
  let hasPromiseModifier = false;
  while (ts.isPropertyAccessExpression(expression)) {
    if (expression.name.text === 'not') {
      isNegated = true;
    } else if (
      expression.name.text === 'resolves' ||
      expression.name.text === 'rejects'
    ) {
      hasPromiseModifier = true;
    } else {
      return undefined;
    }
    expression = unwrapAssertionExpression(expression.expression);
  }

  if (!ts.isCallExpression(expression)) return undefined;
  const factory = expectFactoryCall(expression, expectBindings, framework);
  if (!factory || !factory.actual) return undefined;

  return {
    matcher,
    expected: matcher.arguments[0],
    actual: factory.actual,
    matcherName: matcher.expression.name.text,
    isNegated,
    isSoft: factory.isSoft,
    isPolled: factory.isPolled,
    pollResultKnown: factory.pollResultKnown,
    hasPromiseModifier,
  };
}

function unwrapAssertionExpression(expression: ts.Expression): ts.Expression {
  while (
    ts.isParenthesizedExpression(expression) ||
    ts.isAsExpression(expression) ||
    ts.isTypeAssertionExpression(expression) ||
    ts.isNonNullExpression(expression)
  )
    expression = expression.expression;
  return expression;
}

function expectFactoryCall(
  call: ts.CallExpression,
  expectBindings: readonly string[] | undefined,
  framework: Framework | undefined,
): ExpectFactoryCall | undefined {
  const actual = call.arguments[0];
  if (isExpectReference(call.expression, expectBindings)) {
    return { actual, isSoft: false, isPolled: false, pollResultKnown: false };
  }

  if (framework !== 'vitest' && framework !== 'playwright') return undefined;
  let callee = call.expression;
  let isExpectFactory = false;
  let isSoft = false;
  let isPolled = false;
  while (ts.isPropertyAccessExpression(callee)) {
    if (callee.name.text === 'soft' || callee.name.text === 'poll') {
      isExpectFactory = true;
      if (callee.name.text === 'soft') isSoft = true;
      if (callee.name.text === 'poll') isPolled = true;
      callee = callee.expression;
    } else {
      return undefined;
    }
  }

  if (!isExpectFactory || !isExpectReference(callee, expectBindings)) {
    return undefined;
  }

  const pollResult =
    isPolled && actual ? pollingResultExpression(actual) : undefined;
  return {
    actual: pollResult?.expression ?? actual,
    isSoft,
    isPolled,
    pollResultKnown: pollResult !== undefined,
  };
}

function pollingResultExpression(
  callback: ts.Expression,
): { readonly expression: ts.Expression } | undefined {
  if (!ts.isArrowFunction(callback) && !ts.isFunctionExpression(callback)) {
    return undefined;
  }
  if (!ts.isBlock(callback.body)) return { expression: callback.body };
  if (
    callback.body.statements.length === 1 &&
    ts.isReturnStatement(callback.body.statements[0]!) &&
    callback.body.statements[0]!.expression
  ) {
    return { expression: callback.body.statements[0]!.expression };
  }
  return undefined;
}

export function isSimpleLiteral(expression: ts.Expression): boolean {
  return (
    ts.isStringLiteralLike(expression) ||
    ts.isNumericLiteral(expression) ||
    expression.kind === ts.SyntaxKind.TrueKeyword ||
    expression.kind === ts.SyntaxKind.FalseKeyword ||
    expression.kind === ts.SyntaxKind.NullKeyword
  );
}

export function literalKey(expression: ts.Expression): string {
  if (ts.isStringLiteralLike(expression)) return `string:${expression.text}`;
  return `${expression.kind}:${expression.getText()}`;
}

export function structuralText(expression: ts.Expression): string {
  return ts
    .createPrinter({ removeComments: true })
    .printNode(ts.EmitHint.Expression, expression, expression.getSourceFile());
}

export function structurallyIdenticalArguments(
  actual: readonly ts.Expression[],
  expected: readonly ts.Expression[],
): boolean {
  return (
    actual.length === expected.length &&
    actual.every(
      (argument, index) =>
        structuralText(argument) === structuralText(expected[index]!),
    )
  );
}

export function isUnitTest(testCase: TestCase): boolean {
  return (
    testCase.type === 'unit' ||
    (testCase.type === 'unknown' && testCase.framework !== 'playwright')
  );
}

export function finding(
  testCase: TestCase,
  node: ts.Node,
  ruleId: string,
  classification: Classification,
  severity: Severity,
  confidence: Confidence,
  message: string,
  remediation: string,
): Finding {
  const context = testCase.analysisContext;
  const identity = context?.identity;
  const evidenceOffset = identity
    ? ts.isSourceFile(node)
      ? context.callbackStart
      : node.getStart(node.getSourceFile())
    : undefined;
  return {
    ruleId,
    classification,
    severity,
    confidence,
    filePath: testCase.filePath,
    line: lineFor(testCase, node),
    message,
    remediation,
    ...(identity && evidenceOffset !== undefined
      ? { testId: identity.testId, evidenceOffset }
      : {}),
  };
}
