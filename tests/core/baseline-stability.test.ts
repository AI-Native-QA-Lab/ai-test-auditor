import { expect, it } from 'vitest';
import { compareBaseline, parseBaseline } from '../../src/core/baseline';
import type { Finding } from '../../src/core/types';

const baseline = parseBaseline({
  version: '1',
  id: 'main',
  findings: [
    {
      ruleId: 'UT002',
      filePath: 'tests/example.test.ts',
      line: 12,
      classification: 'FAKE',
      severity: 'CRITICAL',
    },
  ],
});

const finding: Finding = {
  ruleId: 'UT002',
  filePath: '/checkout/tests/example.test.ts',
  line: 12,
  classification: 'FAKE',
  severity: 'CRITICAL',
  confidence: 'HIGH',
  message: 'same literal',
  remediation: 'compare independent values',
};

it.each([
  ['unchanged', [finding], 1, 0],
  ['inserted line', [{ ...finding, line: 13 }], 0, 1],
  [
    'moved file',
    [{ ...finding, filePath: '/checkout/tests/moved.test.ts' }],
    0,
    1,
  ],
  ['duplicate current findings', [finding, finding], 2, 0],
] as const)(
  'records v1 baseline behavior for %s',
  (_case, findings, historicalFindingCount, newFindingCount) => {
    expect(compareBaseline(baseline, findings, '/checkout')).toEqual({
      version: '1',
      id: 'main',
      historicalFindingCount,
      newFindingCount,
    });
  },
);

it('rejects duplicate identities in the saved v1 baseline', () => {
  expect(() =>
    parseBaseline({
      version: '1',
      id: 'main',
      findings: [baseline.findings[0], baseline.findings[0]],
    }),
  ).toThrow();
});
