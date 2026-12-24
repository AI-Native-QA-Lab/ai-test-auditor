import { readFile } from 'node:fs/promises';
import { isRuleOutcome } from '../rules/catalog.js';
import {
  findingAssociationKey,
  isIdentityRelativePath,
  testIdentityId,
} from './test-identity.js';
import {
  classifyTest,
  countClassifications,
  summarizeAudit,
} from './summary.js';
import type {
  AdvisoryDecision,
  AuditTestCase,
  AuditSummary,
  Classification,
  Confidence,
  DecisionBaselineContext,
  DecisionEnvelope,
  DecisionPolicyContext,
  DecisionReasonCode,
  Finding,
  Framework,
  IdentifiedTestCase,
  NativeAssertionBinding,
  Severity,
  TestCase,
  TestType,
} from './types.js';

export type {
  AdvisoryDecision,
  DecisionEnvelope,
  DecisionReasonCode,
} from './types.js';

export class DecisionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DecisionError';
  }
}

const classifications: readonly Classification[] = [
  'INVALID',
  'FAKE',
  'WEAK',
  'STRONG',
  'UNASSESSED',
];
const severities: readonly Severity[] = ['CRITICAL', 'WARNING', 'INFO'];
const confidences: readonly Confidence[] = ['HIGH', 'MEDIUM', 'LOW'];
const frameworks: readonly Framework[] = [
  'jest',
  'vitest',
  'playwright',
  'node-test',
  'unknown',
];
const testTypes: readonly TestType[] = ['unit', 'api', 'e2e', 'unknown'];

export function parseDecisionEnvelope(value: unknown): DecisionEnvelope {
  const envelope = object(value, 'Decision envelope');
  exactKeys(envelope, ['version', 'audit'], 'Decision envelope');
  if (envelope.version !== '1' && envelope.version !== '2') {
    throw new DecisionError('Decision envelope must have version "1" or "2".');
  }

  const audit = object(envelope.audit, 'Decision audit');
  exactKeys(
    audit,
    ['tests', 'findings', 'summary', 'policy', 'baseline'],
    'Decision audit',
    ['policy', 'baseline'],
  );
  if (!Array.isArray(audit.tests) || !Array.isArray(audit.findings)) {
    throw new DecisionError(
      'Decision audit must contain tests and findings arrays.',
    );
  }

  const identifiedTests =
    envelope.version === '2'
      ? audit.tests.map(parseIdentifiedTestCase)
      : undefined;
  const tests = identifiedTests ?? audit.tests.map(parseTestCase);
  const owners = identifiedTests
    ? new Map(identifiedTests.map((test) => [test.testId, test]))
    : undefined;
  if (owners && owners.size !== identifiedTests!.length) {
    throw new DecisionError('Decision test identity is duplicated.');
  }
  const findings = owners
    ? parseIdentifiedFindings(audit.findings, owners)
    : audit.findings.map(parseFinding);
  const summary = parseSummary(audit.summary);
  const policy =
    audit.policy === undefined ? undefined : parsePolicy(audit.policy);
  const baseline =
    audit.baseline === undefined ? undefined : parseBaseline(audit.baseline);
  validateStaticSnapshot(tests, findings, summary, Boolean(owners));

  if (identifiedTests) {
    return {
      version: '2',
      audit: { tests: identifiedTests, findings, summary, policy, baseline },
    };
  }

  return {
    version: '1',
    audit: { tests, findings, summary, policy, baseline },
  };
}

function parseIdentifiedTestCase(value: unknown): IdentifiedTestCase {
  const test = object(value, 'Decision identified test case');
  const {
    testId,
    relativeFilePath,
    registrationOffset,
    callbackOffset,
    ...base
  } = test;
  const parsed = parseTestCase(base);
  const portableFile = parsed.filePath.replaceAll('\\', '/');
  if (
    !isIdentityRelativePath(relativeFilePath) ||
    !/^(?:\/|[A-Za-z]:\/)/u.test(portableFile) ||
    portableFile.split('/').some((part) => part === '.' || part === '..') ||
    !portableFile.endsWith('/' + relativeFilePath) ||
    !identityOffset(registrationOffset) ||
    !identityOffset(callbackOffset) ||
    typeof testId !== 'string' ||
    testId !== testIdentityId(relativeFilePath, registrationOffset)
  ) {
    throw new DecisionError('Decision test identity is invalid.');
  }
  return {
    ...parsed,
    testId,
    relativeFilePath,
    registrationOffset,
    callbackOffset,
  };
}

function parseIdentifiedFindings(
  values: readonly unknown[],
  owners: ReadonlyMap<string, IdentifiedTestCase>,
): readonly Finding[] {
  const seen = new Set<string>();
  return values.map((value) => {
    const finding = object(value, 'Decision identified finding');
    if (finding.ruleId === 'PARSER001') return parseFinding(finding);
    const { testId, evidenceOffset, ...base } = finding;
    const parsed = parseFinding(base);
    if (
      typeof testId !== 'string' ||
      !identityOffset(evidenceOffset) ||
      owners.get(testId)?.filePath !== parsed.filePath
    ) {
      throw new DecisionError(
        'Decision finding owner or evidence location is invalid.',
      );
    }
    const identified = { ...parsed, testId, evidenceOffset };
    const key = findingAssociationKey(identified);
    if (seen.has(key)) {
      throw new DecisionError('Decision finding association is duplicated.');
    }
    seen.add(key);
    return identified;
  });
}

function identityOffset(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export async function loadDecisionEnvelope(
  path: string,
): Promise<DecisionEnvelope> {
  try {
    return parseDecisionEnvelope(JSON.parse(await readFile(path, 'utf8')));
  } catch (error) {
    if (error instanceof DecisionError) throw error;
    throw new DecisionError(`Decision envelope cannot be read: ${path}`);
  }
}

export function createAdvisoryDecision(
  envelope: DecisionEnvelope,
): AdvisoryDecision {
  const { summary, policy, baseline } = envelope.audit;
  const reasonCodes: DecisionReasonCode[] = [];
  if (summary.invalid > 0) reasonCodes.push('STATIC_INVALID_INPUT');
  if (summary.fake > 0) reasonCodes.push('STATIC_FAKE_FINDINGS');
  if (summary.weak > 0) reasonCodes.push('STATIC_WEAK_FINDINGS');
  if (reasonCodes.length === 0) reasonCodes.push('NO_STATIC_FAKE_FINDINGS');

  return {
    version: '1',
    mode: 'advisory',
    recommendation:
      summary.invalid > 0
        ? 'invalid-static-input'
        : summary.fake > 0 || summary.weak > 0
          ? 'attention'
          : 'no-static-fake-findings',
    reasonCodes,
    staticSummary: {
      fake: summary.fake,
      weak: summary.weak,
      invalid: summary.invalid,
    },
    context: {
      ...(policy ? { policyId: policy.id } : {}),
      ...(baseline ? { baselineId: baseline.id } : {}),
    },
  };
}

function parseTestCase(value: unknown): AuditTestCase {
  const testCase = object(value, 'Decision test case');
  exactKeys(
    testCase,
    [
      'filePath',
      'name',
      'framework',
      'type',
      'line',
      'source',
      'body',
      'nativeAssertionBindings',
    ],
    'Decision test case',
    ['nativeAssertionBindings'],
  );
  if (
    !nonEmpty(testCase.filePath) ||
    !nonEmpty(testCase.name) ||
    !frameworks.includes(testCase.framework as Framework) ||
    !testTypes.includes(testCase.type as TestType) ||
    !positiveInteger(testCase.line) ||
    typeof testCase.source !== 'string' ||
    typeof testCase.body !== 'string'
  ) {
    throw new DecisionError('Decision test case is invalid.');
  }
  const nativeAssertionBindings =
    testCase.nativeAssertionBindings === undefined
      ? undefined
      : parseNativeAssertionBindings(testCase.nativeAssertionBindings);
  return {
    filePath: testCase.filePath,
    name: testCase.name,
    framework: testCase.framework as Framework,
    type: testCase.type as TestType,
    line: testCase.line,
    source: testCase.source,
    body: testCase.body,
    ...(nativeAssertionBindings ? { nativeAssertionBindings } : {}),
  };
}

function parseNativeAssertionBindings(
  value: unknown,
): readonly NativeAssertionBinding[] {
  if (!Array.isArray(value)) {
    throw new DecisionError(
      'Decision test case native assertion bindings must be an array.',
    );
  }

  return value.map((candidate, index) => {
    const binding = object(
      candidate,
      `Decision native assertion binding ${index}`,
    );
    if (binding.kind === 'namespace') {
      exactKeys(
        binding,
        ['localName', 'kind'],
        `Decision native assertion binding ${index}`,
      );
      if (!nonEmpty(binding.localName)) {
        throw new DecisionError(
          `Decision native assertion binding ${index} is invalid.`,
        );
      }
      return {
        localName: binding.localName,
        kind: 'namespace',
      };
    }

    if (binding.kind === 'method') {
      exactKeys(
        binding,
        ['localName', 'kind', 'methodName'],
        `Decision native assertion binding ${index}`,
      );
      if (!nonEmpty(binding.localName) || !nonEmpty(binding.methodName)) {
        throw new DecisionError(
          `Decision native assertion binding ${index} is invalid.`,
        );
      }
      return {
        localName: binding.localName,
        kind: 'method',
        methodName: binding.methodName,
      };
    }

    throw new DecisionError(
      `Decision native assertion binding ${index} is invalid.`,
    );
  });
}

function parseFinding(value: unknown): Finding {
  const finding = object(value, 'Decision finding');
  exactKeys(
    finding,
    [
      'ruleId',
      'severity',
      'classification',
      'confidence',
      'filePath',
      'line',
      'message',
      'remediation',
    ],
    'Decision finding',
  );
  if (
    !nonEmpty(finding.ruleId) ||
    !severities.includes(finding.severity as Severity) ||
    !classifications.includes(finding.classification as Classification) ||
    !confidences.includes(finding.confidence as Confidence) ||
    !nonEmpty(finding.filePath) ||
    !positiveInteger(finding.line) ||
    typeof finding.message !== 'string' ||
    typeof finding.remediation !== 'string'
  ) {
    throw new DecisionError('Decision finding is invalid.');
  }
  const parsed: Finding = {
    ruleId: finding.ruleId,
    severity: finding.severity as Severity,
    classification: finding.classification as Classification,
    confidence: finding.confidence as Confidence,
    filePath: finding.filePath,
    line: finding.line,
    message: finding.message,
    remediation: finding.remediation,
  };
  if (!isRuleOutcome(parsed.ruleId, parsed)) {
    throw new DecisionError(
      'Decision finding does not match the rule catalog.',
    );
  }
  return parsed;
}

function parseSummary(value: unknown): AuditSummary {
  const summary = object(value, 'Decision audit summary');
  exactKeys(
    summary,
    [
      'total',
      'assessed',
      'fake',
      'weak',
      'invalid',
      'unassessed',
      'fakeTestRatio',
      'trustScore',
    ],
    'Decision audit summary',
  );
  if (
    !nonNegativeInteger(summary.total) ||
    !nonNegativeInteger(summary.assessed) ||
    !nonNegativeInteger(summary.fake) ||
    !nonNegativeInteger(summary.weak) ||
    !nonNegativeInteger(summary.invalid) ||
    !nonNegativeInteger(summary.unassessed) ||
    !finiteNumber(summary.fakeTestRatio) ||
    !finiteNumber(summary.trustScore)
  ) {
    throw new DecisionError('Decision audit summary is invalid.');
  }
  return {
    total: summary.total,
    assessed: summary.assessed,
    fake: summary.fake,
    weak: summary.weak,
    invalid: summary.invalid,
    unassessed: summary.unassessed,
    fakeTestRatio: summary.fakeTestRatio,
    trustScore: summary.trustScore,
  };
}

function parsePolicy(value: unknown): DecisionPolicyContext {
  const policy = object(value, 'Decision policy context');
  exactKeys(policy, ['version', 'id', 'mode'], 'Decision policy context');
  if (
    policy.version !== '1' ||
    !nonEmpty(policy.id) ||
    policy.mode !== 'advisory'
  ) {
    throw new DecisionError('Decision policy context is invalid.');
  }
  return { version: '1', id: policy.id, mode: 'advisory' };
}

function parseBaseline(value: unknown): DecisionBaselineContext {
  const baseline = object(value, 'Decision baseline context');
  exactKeys(baseline, ['version', 'id'], 'Decision baseline context');
  if (baseline.version !== '1' || !nonEmpty(baseline.id)) {
    throw new DecisionError('Decision baseline context is invalid.');
  }
  return { version: '1', id: baseline.id };
}

function validateStaticSnapshot(
  tests: readonly AuditTestCase[],
  findings: readonly Finding[],
  summary: AuditSummary,
  identified = false,
): void {
  const parserFindings = findings.filter(
    (finding) => finding.ruleId === 'PARSER001',
  );
  if (
    parserFindings.some(
      (finding) =>
        finding.classification !== 'INVALID' ||
        finding.severity !== 'WARNING' ||
        finding.confidence !== 'HIGH',
    ) ||
    findings.some(
      (finding) =>
        finding.classification === 'INVALID' && finding.ruleId !== 'PARSER001',
    )
  ) {
    throw new DecisionError('Decision parser findings are invalid.');
  }

  const classifiedTests = tests.map((testCase) =>
    classifyTest(
      findings.filter(
        (finding) =>
          finding.ruleId !== 'PARSER001' &&
          (identified
            ? finding.testId === (testCase as IdentifiedTestCase).testId
            : findingBelongsToTest(finding, testCase)),
      ),
    ),
  );
  const nonParserFindings = findings.filter(
    (finding) => finding.ruleId !== 'PARSER001',
  );
  if (
    !identified &&
    nonParserFindings.some(
      (finding) =>
        tests.filter((testCase) => findingBelongsToTest(finding, testCase))
          .length !== 1,
    )
  ) {
    throw new DecisionError(
      'Decision finding is not uniquely associated with a test case.',
    );
  }

  const expected = summarizeAudit(
    {
      ...countClassifications(classifiedTests),
      invalid: parserFindings.length,
    },
    findings,
  );
  if (JSON.stringify(summary) !== JSON.stringify(expected)) {
    throw new DecisionError(
      'Decision audit summary does not match static findings.',
    );
  }
}

function findingBelongsToTest(finding: Finding, testCase: TestCase): boolean {
  const finalLine = testCase.line + testCase.source.split('\n').length - 1;
  return (
    finding.filePath === testCase.filePath &&
    finding.line >= testCase.line &&
    finding.line <= finalLine
  );
}

function object(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new DecisionError(`${label} must be an object.`);
  }
  return value as Record<string, unknown>;
}

function exactKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
  label: string,
  optional: readonly string[] = [],
): void {
  if (
    Object.keys(value).some((key) => !allowed.includes(key)) ||
    allowed.some((key) => !optional.includes(key) && !(key in value))
  ) {
    throw new DecisionError(`${label} has unsupported or missing fields.`);
  }
}

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function positiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function nonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function finiteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
