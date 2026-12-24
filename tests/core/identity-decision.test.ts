import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import {
  createAdvisoryDecision,
  DecisionError,
  parseDecisionEnvelope,
} from '../../src/core/decision';
import { createGateResult } from '../../src/core/gate';

const id = (path: string, offset: number) =>
  createHash('sha256')
    .update(path + '\0' + offset)
    .digest('hex');
const path = '/project/suite.test.ts';
const relativeFilePath = 'suite.test.ts';
const tests = [50, 90].map((registrationOffset, index) => ({
  filePath: path,
  relativeFilePath,
  testId: id(relativeFilePath, registrationOffset),
  registrationOffset,
  callbackOffset: registrationOffset + 12,
  name: 'test-' + index,
  framework: 'vitest',
  type: 'unit',
  line: 3,
  source: '() => { helper(); }',
  body: '{ helper(); }',
}));
const findings = tests.map((test) => ({
  ruleId: 'UT002',
  classification: 'FAKE',
  severity: 'CRITICAL',
  confidence: 'HIGH',
  filePath: path,
  line: 2,
  message: 'same literal',
  remediation: 'compare an independent value',
  testId: test.testId,
  evidenceOffset: 10,
}));
const envelope = {
  version: '2',
  audit: {
    tests,
    findings,
    summary: {
      total: 2,
      assessed: 2,
      fake: 2,
      weak: 0,
      invalid: 0,
      unassessed: 0,
      fakeTestRatio: 100,
      trustScore: 50,
    },
  },
};

it('validates shared evidence per owner and preserves FAKE-only decisions', () => {
  const parsed = parseDecisionEnvelope(envelope);
  expect(parsed.version).toBe('2');
  expect(createAdvisoryDecision(parsed).recommendation).toBe('attention');
  expect(
    createGateResult(
      { version: '1', id: 'gate', mode: 'gate', blockOn: ['FAKE'] },
      parsed,
    ),
  ).toMatchObject({
    status: 'blocked',
    staticSummary: { fake: 2, weak: 0, invalid: 0 },
  });
});

it.each([
  [
    'missing ID',
    {
      ...envelope,
      audit: {
        ...envelope.audit,
        tests: [{ ...tests[0], testId: undefined }, tests[1]],
      },
    },
  ],
  [
    'duplicate ID',
    { ...envelope, audit: { ...envelope.audit, tests: [tests[0], tests[0]] } },
  ],
  [
    'wrong hash',
    {
      ...envelope,
      audit: {
        ...envelope.audit,
        tests: [{ ...tests[0], testId: '0'.repeat(64) }, tests[1]],
      },
    },
  ],
  [
    'unsafe relative path',
    {
      ...envelope,
      audit: {
        ...envelope.audit,
        tests: [
          {
            ...tests[0],
            relativeFilePath: '../suite.test.ts',
            testId: id('../suite.test.ts', 50),
          },
          tests[1],
        ],
      },
    },
  ],
  [
    'unknown owner',
    {
      ...envelope,
      audit: {
        ...envelope.audit,
        findings: [{ ...findings[0], testId: '0'.repeat(64) }, findings[1]],
      },
    },
  ],
  [
    'different evidence file',
    {
      ...envelope,
      audit: {
        ...envelope.audit,
        findings: [
          { ...findings[0], filePath: '/other/suite.test.ts' },
          findings[1],
        ],
      },
    },
  ],
  [
    'duplicate association',
    {
      ...envelope,
      audit: { ...envelope.audit, findings: [findings[0], findings[0]] },
    },
  ],
  [
    'negative evidence offset',
    {
      ...envelope,
      audit: {
        ...envelope.audit,
        findings: [{ ...findings[0], evidenceOffset: -1 }, findings[1]],
      },
    },
  ],
  [
    'parser with owner',
    {
      ...envelope,
      audit: {
        ...envelope.audit,
        findings: [
          {
            ...findings[0],
            ruleId: 'PARSER001',
            classification: 'INVALID',
            severity: 'WARNING',
          },
        ],
      },
    },
  ],
  [
    'forged summary',
    {
      ...envelope,
      audit: {
        ...envelope.audit,
        summary: { ...envelope.audit.summary, fake: 1 },
      },
    },
  ],
])('rejects v2 %s', (_name, candidate) => {
  expect(() => parseDecisionEnvelope(candidate)).toThrow(DecisionError);
});

it('keeps parser diagnostics separate from test ownership in v2', () => {
  const parser = {
    ruleId: 'PARSER001',
    classification: 'INVALID',
    severity: 'WARNING',
    confidence: 'HIGH',
    filePath: path,
    line: 1,
    message: 'parse error',
    remediation: 'fix syntax',
  };
  const parsed = parseDecisionEnvelope({
    ...envelope,
    audit: {
      tests: [],
      findings: [parser],
      summary: {
        total: 1,
        assessed: 1,
        fake: 0,
        weak: 0,
        invalid: 1,
        unassessed: 0,
        fakeTestRatio: 0,
        trustScore: 90,
      },
    },
  });
  expect(createAdvisoryDecision(parsed).recommendation).toBe(
    'invalid-static-input',
  );
  expect(() =>
    createGateResult(
      { version: '1', id: 'gate', mode: 'gate', blockOn: ['FAKE'] },
      parsed,
    ),
  ).toThrow();
});
