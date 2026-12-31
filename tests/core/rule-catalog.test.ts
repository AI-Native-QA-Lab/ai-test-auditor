import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parsePolicy } from '../../src/core/policy';
import {
  isRuleOutcome,
  RULE_CATALOG,
  supportedRuleIds,
} from '../../src/rules/catalog';

const v12RuleIds = [
  'UT012',
  'UT013',
  'UT014',
  'UT015',
  'API003',
  'API004',
  'API005',
  'API006',
  'API007',
  'API008',
  'API009',
  'API010',
  'E2E005',
  'E2E006',
  'E2E007',
  'E2E008',
  'E2E009',
  'E2E010',
];

describe('v1.2 rule catalog contract', () => {
  it('lists ten Unit, ten API, ten E2E, and one Parser rule', () => {
    const counts = RULE_CATALOG.reduce<Record<string, number>>(
      (result, definition) => ({
        ...result,
        [definition.type]: (result[definition.type] ?? 0) + 1,
      }),
      {},
    );

    expect(counts).toEqual({ unit: 10, api: 10, e2e: 10, parser: 1 });
    expect(new Set(supportedRuleIds()).size).toBe(31);
  });

  it('accepts every planned v1.2 rule ID in an advisory policy', () => {
    expect(() =>
      parsePolicy({
        version: '1',
        id: 'v1.2-all-rules',
        mode: 'advisory',
        disabledRuleIds: v12RuleIds,
      }),
    ).not.toThrow();
  });
});

it('declares distinct legal outcomes for every catalog rule', () => {
  expect(RULE_CATALOG).toHaveLength(31);
  expect(new Set(RULE_CATALOG.map((rule) => rule.id)).size).toBe(31);
  for (const rule of RULE_CATALOG) {
    expect(rule.outcomes.length, rule.id).toBeGreaterThan(0);
    expect(
      new Set(rule.outcomes.map((outcome) => JSON.stringify(outcome))).size,
      rule.id,
    ).toBe(rule.outcomes.length);
    for (const outcome of rule.outcomes) {
      expect(isRuleOutcome(rule.id, outcome), rule.id).toBe(true);
      expect(['FAKE', 'WEAK', 'INVALID']).toContain(outcome.classification);
    }
  }
});

it('accepts complete outcomes rather than mixing their fields', () => {
  const fake = {
    classification: 'FAKE',
    severity: 'CRITICAL',
    confidence: 'HIGH',
  } as const;
  const weak = {
    classification: 'WEAK',
    severity: 'WARNING',
    confidence: 'MEDIUM',
  } as const;
  expect(isRuleOutcome('UT001', fake)).toBe(true);
  expect(isRuleOutcome('UT001', weak)).toBe(true);
  expect(isRuleOutcome('UT001', { ...weak, confidence: 'HIGH' })).toBe(false);
  expect(isRuleOutcome('UT001', { ...fake, severity: 'WARNING' })).toBe(false);
  expect(isRuleOutcome('UT003', { ...weak, confidence: 'HIGH' })).toBe(true);
  expect(isRuleOutcome('UT011', weak)).toBe(true);
  expect(isRuleOutcome('missing', fake)).toBe(false);
});

it.each(['../../docs/rules.md', '../../docs/zh/rules.md'])(
  'matches the classification and severity columns in %s',
  (path) => {
    const markdown = readFileSync(new URL(path, import.meta.url), 'utf8');
    const rows = markdown
      .split('\n')
      .filter((line) => /^\| (UT\d+|API\d+|E2E\d+|PARSER001)\s*\|/.test(line))
      .map((line) => line.split('|').map((part) => part.trim()));
    expect(rows).toHaveLength(RULE_CATALOG.length);
    for (const [, id, classifications, severities] of rows) {
      const rule = RULE_CATALOG.find((entry) => entry.id === id);
      expect(rule, id).toBeDefined();
      expect(classifications.split(' / ').sort(), id).toEqual(
        [
          ...new Set(rule!.outcomes.map((outcome) => outcome.classification)),
        ].sort(),
      );
      expect(severities.split(' / ').sort(), id).toEqual(
        [...new Set(rule!.outcomes.map((outcome) => outcome.severity))].sort(),
      );
    }
  },
);
