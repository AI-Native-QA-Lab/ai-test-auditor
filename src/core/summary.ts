import type { AuditSummary, Classification, Finding } from './types.js';

type Counts = Pick<AuditSummary, 'fake' | 'weak' | 'invalid' | 'unassessed'>;

export function classifyTest(findings: readonly Finding[]): Classification {
  if (findings.some((finding) => finding.classification === 'INVALID'))
    return 'INVALID';
  if (findings.some((finding) => finding.classification === 'FAKE'))
    return 'FAKE';
  if (findings.some((finding) => finding.classification === 'WEAK'))
    return 'WEAK';
  return 'UNASSESSED';
}

export function countClassifications(
  classifications: readonly Classification[],
): Counts {
  const counts = { fake: 0, weak: 0, invalid: 0, unassessed: 0 };
  for (const classification of classifications) {
    if (classification === 'FAKE') counts.fake++;
    else if (classification === 'WEAK') counts.weak++;
    else if (classification === 'INVALID') counts.invalid++;
    else counts.unassessed++;
  }
  return counts;
}

export function summarizeAudit(
  counts: Counts,
  findings: readonly Finding[],
): AuditSummary {
  const { fake, weak, invalid, unassessed } = counts;
  const assessed = fake + weak + invalid;
  const critical = findings.filter(
    (finding) => finding.severity === 'CRITICAL',
  ).length;
  const warning = findings.filter(
    (finding) => finding.severity === 'WARNING',
  ).length;
  return {
    total: assessed + unassessed,
    assessed,
    fake,
    weak,
    invalid,
    unassessed,
    fakeTestRatio:
      assessed === 0 ? 0 : Number(((fake / assessed) * 100).toFixed(2)),
    trustScore: Math.max(0, 100 - critical * 25 - warning * 10),
  };
}
