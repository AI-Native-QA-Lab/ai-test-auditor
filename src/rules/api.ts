import * as ts from 'typescript';
import type { TestAnalysis } from './test-analysis.js';
import {
  finallyMayOverrideFailure,
  isConsoleLoggingStatement,
  isLocallyReachable,
} from './source-flow.js';
import {
  hasPotentialWriteInScope,
  hasPropertyWriteBefore,
  isShadowedAtNode,
  isShadowedBeforeScope,
} from '../core/scope-analysis.js';
import type { Finding, TestCase } from '../core/types.js';
import { finding } from './utils.js';

export function evaluateApiRules(
  testCase: TestCase,
  analysis: TestAnalysis,
): Finding[] {
  if (testCase.type !== 'api') return [];

  const { sourceFile, visit } = analysis;
  const expectBindings = testCase.expectBindings;
  const rootCallbackStart = testCase.analysisContext?.callbackStart;
  const testAssertions = analysis.assertions;
  const findings: Finding[] = [];
  if (
    analysis.hasOnlyZeroArgumentMatchers(
      ['toBeDefined', 'toBeTruthy', 'assert', 'ok'],
      isResponseBody,
    )
  ) {
    findings.push(
      finding(
        testCase,
        testAssertions[0]!.matcher,
        'API002',
        'WEAK',
        'WARNING',
        'HIGH',
        'API002 verifies only that response.body or response.data exists. Static analysis cannot determine whether existence is sufficient for this endpoint.',
        'Add assertions for response content, headers, or persisted effects. Static analysis cannot judge all meaningful API outcomes.',
      ),
    );
  }

  if (
    analysis.hasOnlyZeroArgumentMatchers(
      ['toBeDefined', 'toBeTruthy', 'assert', 'ok'],
      isResponseObject,
    )
  ) {
    findings.push(
      finding(
        testCase,
        testAssertions[0]!.matcher,
        'API003',
        'WEAK',
        'WARNING',
        'HIGH',
        weakMessage(
          'API003 verifies only that the response object exists. Static analysis cannot determine whether its schema or business state is correct.',
        ),
        weakRemediation(
          'Add assertions for response fields, headers, or an independently meaningful business outcome.',
        ),
      ),
    );
  }

  if (
    hasOnlyApiAssertions(
      analysis,
      (assertion) =>
        isResponseBodyOrData(assertion.actual) &&
        !assertion.isNegated &&
        [
          'toEqual',
          'toStrictEqual',
          'toMatchObject',
          'deepEqual',
          'deepStrictEqual',
          'partialDeepStrictEqual',
        ].includes(assertion.matcherName) &&
        Boolean(assertion.expected) &&
        isRequestLike(assertion.expected!),
    )
  ) {
    findings.push(
      finding(
        testCase,
        testAssertions[0]!.matcher,
        'API004',
        'WEAK',
        'WARNING',
        'HIGH',
        weakMessage(
          'API004 compares the response body or data only with a request-like value. Static analysis cannot determine whether the endpoint performed the intended business transformation.',
        ),
        weakRemediation(
          'Assert an independently derived response value or business state in addition to any request echo.',
        ),
      ),
    );
  }

  if (
    hasOnlyApiAssertions(
      analysis,
      (assertion) =>
        isResponseBodyOrData(assertion.actual) &&
        !assertion.isNegated &&
        assertion.matcherName === 'toHaveProperty' &&
        assertion.matcher.arguments.length === 1,
    )
  ) {
    findings.push(
      finding(
        testCase,
        testAssertions[0]!.matcher,
        'API005',
        'WEAK',
        'WARNING',
        'HIGH',
        weakMessage(
          'API005 verifies only that response body or data properties exist. Static analysis cannot determine whether their values satisfy the endpoint contract.',
        ),
        weakRemediation(
          'Assert representative property values, relationships, or persisted effects.',
        ),
      ),
    );
  }

  if (
    analysis.hasOnlyZeroArgumentMatchers(
      ['toBeDefined', 'toBeTruthy', 'assert', 'ok'],
      isResponseHeaders,
    )
  ) {
    findings.push(
      finding(
        testCase,
        testAssertions[0]!.matcher,
        'API006',
        'WEAK',
        'WARNING',
        'HIGH',
        weakMessage(
          'API006 verifies only that response headers exist. Static analysis cannot determine whether the headers describe a correct API result.',
        ),
        weakRemediation(
          'Assert meaningful header values together with response content or business state.',
        ),
      ),
    );
  }

  if (
    hasOnlyApiAssertions(
      analysis,
      (assertion) =>
        isContentTypeExpression(assertion.actual) &&
        [
          'toBe',
          'toEqual',
          'toStrictEqual',
          'toContain',
          'toMatch',
          'equal',
          'strictEqual',
          'deepEqual',
          'deepStrictEqual',
          'partialDeepStrictEqual',
          'match',
        ].includes(assertion.matcherName),
    )
  ) {
    findings.push(
      finding(
        testCase,
        testAssertions[0]!.matcher,
        'API007',
        'WEAK',
        'WARNING',
        'HIGH',
        weakMessage(
          'API007 verifies only response content-type metadata. Static analysis cannot determine whether the response body or business state is correct.',
        ),
        weakRemediation(
          'Add assertions for response content, schema values, or persisted effects.',
        ),
      ),
    );
  }

  if (
    hasOnlyApiAssertions(
      analysis,
      (assertion) =>
        isResponseRequestMetadata(assertion.actual) &&
        [
          'toBe',
          'toEqual',
          'toStrictEqual',
          'toContain',
          'toMatch',
          'equal',
          'strictEqual',
          'deepEqual',
          'deepStrictEqual',
          'partialDeepStrictEqual',
          'match',
        ].includes(assertion.matcherName),
    )
  ) {
    findings.push(
      finding(
        testCase,
        testAssertions[0]!.matcher,
        'API008',
        'WEAK',
        'WARNING',
        'HIGH',
        weakMessage(
          'API008 verifies only request method or URL metadata exposed by the response. Static analysis cannot determine whether the API behavior is correct.',
        ),
        weakRemediation(
          'Add assertions for response data, error behavior, or business state.',
        ),
      ),
    );
  }

  if (hasOnlyApiAssertions(analysis, isEmptyResponseAssertion)) {
    findings.push(
      finding(
        testCase,
        testAssertions[0]!.matcher,
        'API009',
        'WEAK',
        'WARNING',
        'HIGH',
        weakMessage(
          'API009 checks only an empty or zero-length response result. Static analysis cannot determine whether the empty result is the intended business outcome.',
        ),
        weakRemediation(
          'Assert the response state and the relevant non-empty or explicitly empty business contract.',
        ),
      ),
    );
  }

  visit(
    sourceFile,
    (node) => {
      if (!ts.isCatchClause(node)) return;
      const statements = node.block.statements;
      const onlyLogs =
        statements.length === 0 || statements.every(isConsoleLoggingStatement);
      const tryStatement = node.parent;
      if (
        !onlyLogs ||
        !ts.isTryStatement(tryStatement) ||
        finallyMayOverrideFailure(tryStatement) ||
        !containsAwaitedRequest(tryStatement.tryBlock, testCase)
      ) {
        return;
      }

      findings.push(
        finding(
          testCase,
          node,
          'API010',
          'FAKE',
          'CRITICAL',
          'HIGH',
          'API010 discards an awaited API request failure in an empty or console-only catch. Static analysis cannot determine whether the failure was expected.',
          'Assert the expected error or rethrow the request failure so an unexpected API error can fail the test.',
        ),
      );
    },
    {
      expectBindings,
      framework: testCase.framework,
      rootCallbackStart,
    },
  );
  if (
    !analysis.hasCompleteAssertions() ||
    testAssertions.length === 0 ||
    !testAssertions.every((assertion) => isResponseStatus(assertion.actual))
  ) {
    return findings;
  }

  findings.push(
    finding(
      testCase,
      testAssertions[0].matcher,
      'API001',
      'WEAK',
      'WARNING',
      'HIGH',
      'API001 verifies only response.status or response.statusCode. Static analysis cannot determine whether status is sufficient for this endpoint.',
      'Add assertions for response behavior, body, headers, or persisted effects. Static analysis cannot judge all meaningful API outcomes.',
    ),
  );
  return findings;
}

function isResponseBody(expression: ts.Expression): boolean {
  return (
    ts.isPropertyAccessExpression(expression) &&
    ts.isIdentifier(expression.expression) &&
    expression.expression.text === 'response' &&
    ['body', 'data'].includes(expression.name.text)
  );
}

function isResponseObject(expression: ts.Expression): boolean {
  return ts.isIdentifier(expression) && expression.text === 'response';
}

function isResponseBodyOrData(expression: ts.Expression): boolean {
  return isResponseBody(expression);
}

function isResponseHeaders(expression: ts.Expression): boolean {
  return (
    ts.isPropertyAccessExpression(expression) &&
    isResponseObject(expression.expression) &&
    expression.name.text === 'headers'
  );
}

function isRequestLike(expression: ts.Expression): boolean {
  if (ts.isIdentifier(expression)) {
    return ['requestBody', 'requestPayload', 'payload', 'input'].includes(
      expression.text,
    );
  }
  return (
    ts.isPropertyAccessExpression(expression) &&
    ts.isIdentifier(expression.expression) &&
    expression.expression.text === 'request' &&
    ['body', 'data'].includes(expression.name.text)
  );
}

function isContentTypeExpression(expression: ts.Expression): boolean {
  if (
    ts.isCallExpression(expression) &&
    ts.isPropertyAccessExpression(expression.expression) &&
    expression.expression.name.text === 'get' &&
    isResponseHeaders(expression.expression.expression)
  ) {
    const name = expression.arguments[0];
    return Boolean(
      name &&
      ts.isStringLiteralLike(name) &&
      name.text.toLowerCase() === 'content-type',
    );
  }
  return (
    ts.isElementAccessExpression(expression) &&
    isResponseHeaders(expression.expression) &&
    Boolean(
      expression.argumentExpression &&
      ts.isStringLiteralLike(expression.argumentExpression) &&
      expression.argumentExpression.text.toLowerCase() === 'content-type',
    )
  );
}

function isResponseRequestMetadata(expression: ts.Expression): boolean {
  return (
    ts.isCallExpression(expression) &&
    ts.isPropertyAccessExpression(expression.expression) &&
    ['method', 'url'].includes(expression.expression.name.text) &&
    ts.isPropertyAccessExpression(expression.expression.expression) &&
    isResponseObject(expression.expression.expression.expression) &&
    expression.expression.expression.name.text === 'request'
  );
}

function isEmptyResponseAssertion(
  assertion: TestAnalysis['assertions'][number],
): boolean {
  if (assertion.isNegated) return false;

  if (!isResponseBodyOrData(assertion.actual)) {
    const expected = assertion.expected;
    if (!expected) return false;
    return (
      ts.isPropertyAccessExpression(assertion.actual) &&
      assertion.actual.name.text === 'length' &&
      isResponseBodyOrData(assertion.actual.expression) &&
      [
        'toBe',
        'toEqual',
        'toStrictEqual',
        'equal',
        'strictEqual',
        'deepEqual',
        'deepStrictEqual',
      ].includes(assertion.matcherName) &&
      isNumericZero(expected)
    );
  }

  const expected = assertion.expected;
  if (!expected) return false;
  return (
    [
      'toEqual',
      'toStrictEqual',
      'deepEqual',
      'deepStrictEqual',
      'partialDeepStrictEqual',
    ].includes(assertion.matcherName) &&
    ((ts.isObjectLiteralExpression(expected) &&
      expected.properties.length === 0) ||
      (ts.isArrayLiteralExpression(expected) && expected.elements.length === 0))
  );
}

function isNumericZero(expression: ts.Expression): boolean {
  return ts.isNumericLiteral(expression) && expression.text === '0';
}

function hasOnlyApiAssertions(
  analysis: TestAnalysis,
  predicate: (assertion: TestAnalysis['assertions'][number]) => boolean,
): boolean {
  return (
    analysis.hasCompleteAssertions() && analysis.assertions.every(predicate)
  );
}

function weakMessage(detail: string): string {
  return `${detail} Static analysis cannot determine whether the limited assertion is sufficient for this endpoint.`;
}

function weakRemediation(detail: string): string {
  return `${detail} Static analysis cannot judge all meaningful API outcomes.`;
}

function containsAwaitedRequest(block: ts.Block, testCase: TestCase): boolean {
  let found = false;
  function visit(node: ts.Node): void {
    if (found || ts.isFunctionLike(node) || ts.isTryStatement(node)) return;
    if (ts.isAwaitExpression(node)) {
      let expression: ts.Expression = node.expression;
      while (
        ts.isParenthesizedExpression(expression) ||
        ts.isAsExpression(expression) ||
        ts.isNonNullExpression(expression) ||
        ts.isTypeAssertionExpression(expression)
      ) {
        expression = expression.expression;
      }
      if (
        ts.isCallExpression(expression) &&
        isLocallyReachable(node, block) &&
        isSupportedRequest(expression, testCase)
      ) {
        found = true;
        return;
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(block);
  return found;
}

function isSupportedRequest(
  call: ts.CallExpression,
  testCase: TestCase,
): boolean {
  if (
    call.questionDotToken ||
    !ts.isPropertyAccessExpression(call.expression) ||
    call.expression.questionDotToken ||
    !ts.isIdentifier(call.expression.expression)
  ) {
    return false;
  }
  const receiver = call.expression.expression;
  const method = call.expression.name.text;
  const source = receiver.getSourceFile();
  const axiosImport = source.statements.find(
    (statement) =>
      ts.isImportDeclaration(statement) &&
      ts.isStringLiteral(statement.moduleSpecifier) &&
      statement.moduleSpecifier.text === 'axios' &&
      !statement.importClause?.isTypeOnly &&
      statement.importClause?.name?.text === receiver.text,
  );
  if (axiosImport) {
    return (
      [
        'get',
        'post',
        'put',
        'patch',
        'delete',
        'head',
        'options',
        'request',
      ].includes(method) &&
      !isShadowedAtNode(receiver, receiver.text) &&
      !hasPotentialWriteInScope(source, receiver.text, axiosImport, receiver) &&
      !hasPropertyWriteBefore(source, receiver.text, method, receiver)
    );
  }

  if (
    !testCase.analysisContext?.playwrightRequestFixture ||
    !['get', 'post', 'put', 'patch', 'delete', 'head', 'fetch'].includes(method)
  ) {
    return false;
  }
  let parent: ts.Node | undefined = receiver.parent;
  while (parent && !ts.isSourceFile(parent)) {
    if (
      ts.isFunctionLike(parent) &&
      parent.getStart(source) === testCase.analysisContext?.callbackStart &&
      'body' in parent &&
      parent.body &&
      ts.isBlock(parent.body)
    ) {
      const parameter = parent.parameters[0];
      if (!parameter || !ts.isObjectBindingPattern(parameter.name))
        return false;
      const boundRequest = parameter.name.elements.some((element) => {
        const property = element.propertyName ?? element.name;
        return (
          !element.dotDotDotToken &&
          !element.initializer &&
          ts.isIdentifier(element.name) &&
          element.name.text === receiver.text &&
          (ts.isIdentifier(property) || ts.isStringLiteral(property)) &&
          property.text === 'request'
        );
      });
      return (
        boundRequest &&
        !isShadowedBeforeScope(receiver, receiver.text, parent) &&
        !hasPotentialWriteInScope(
          parent.body,
          receiver.text,
          parent,
          receiver,
        ) &&
        !hasPropertyWriteBefore(parent.body, receiver.text, method, receiver)
      );
    }
    parent = parent.parent;
  }
  return false;
}

function isResponseStatus(expression: ts.Expression): boolean {
  return (
    ts.isPropertyAccessExpression(expression) &&
    ts.isIdentifier(expression.expression) &&
    expression.expression.text === 'response' &&
    (expression.name.text === 'status' || expression.name.text === 'statusCode')
  );
}
