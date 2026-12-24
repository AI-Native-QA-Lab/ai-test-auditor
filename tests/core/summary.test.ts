import { expect, it } from 'vitest';
import {
  classifyTest,
  countClassifications,
  summarizeAudit,
} from '../../src/core/summary';
import type { Finding } from '../../src/core/types';

const finding = (
  classification: Finding['classification'],
  severity: Finding['severity'],
): Finding => ({
  ruleId: classification === 'INVALID' ? 'PARSER001' : 'UT002',
  classification,
  severity,
  confidence: 'HIGH',
  filePath: 'example.test.ts',
  line: 1,
  message: 'Finding',
  remediation: 'Review the source',
});

it('classifies once by precedence and counts parser diagnostics separately', () => {
  const fake = finding('FAKE', 'CRITICAL');
  const weak = finding('WEAK', 'WARNING');
  const parser = finding('INVALID', 'WARNING');
  const classes = [
    classifyTest([weak, fake]),
    classifyTest([weak]),
    classifyTest([]),
  ];
  const counts = countClassifications(classes);
  const summary = summarizeAudit({ ...counts, invalid: 2 }, [
    fake,
    weak,
    parser,
    parser,
  ]);
  expect(summary).toEqual({
    total: 5,
    assessed: 4,
    fake: 1,
    weak: 1,
    invalid: 2,
    unassessed: 1,
    fakeTestRatio: 25,
    trustScore: 45,
  });
});

it('keeps empty summaries neutral and scores per finding', () => {
  expect(summarizeAudit(countClassifications([]), [])).toMatchObject({
    total: 0,
    assessed: 0,
    fakeTestRatio: 0,
    trustScore: 100,
  });
  const fake = finding('FAKE', 'CRITICAL');
  expect(
    summarizeAudit(countClassifications(['FAKE']), [fake, fake]).trustScore,
  ).toBe(50);
});
