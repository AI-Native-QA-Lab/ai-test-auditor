import type { Finding, TestCase } from './types.js';
import { evaluateApiRules } from '../rules/api.js';
import { evaluateE2eRules } from '../rules/e2e.js';
import { evaluateUnitRules } from '../rules/unit.js';
import { isRuleOutcome } from '../rules/catalog.js';
import { analyzeTest, type TestAnalysis } from '../rules/test-analysis.js';

export interface Rule {
  readonly id: string;
  evaluate(testCase: TestCase, analysis: TestAnalysis): readonly Finding[];
}

const rules: readonly Rule[] = [
  { id: 'UT', evaluate: evaluateUnitRules },
  { id: 'API', evaluate: evaluateApiRules },
  { id: 'E2E', evaluate: evaluateE2eRules },
];

export function evaluateRules(testCase: TestCase): Finding[] {
  const analysis = analyzeTest(testCase);
  const findings = rules.flatMap((rule) => rule.evaluate(testCase, analysis));
  for (const finding of findings) {
    if (!isRuleOutcome(finding.ruleId, finding)) {
      throw new Error(
        `Rule ${finding.ruleId} emitted an outcome outside the catalog.`,
      );
    }
  }
  return findings;
}
