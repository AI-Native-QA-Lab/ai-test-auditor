import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { RULE_CATALOG } from '../../src/rules/catalog';

it('covers every catalog rule and outcome with positive and negative fixture evidence', async () => {
  const manifest = JSON.parse(
    await readFile('benchmarks/manifest.json', 'utf8'),
  ) as {
    cases: {
      expectedFindings: { ruleId: string; classification: string }[];
      nonTriggers: string[];
    }[];
  };
  const positive = new Set(
    manifest.cases.flatMap((item) =>
      item.expectedFindings.map(
        (finding) => `${finding.ruleId}:${finding.classification}`,
      ),
    ),
  );
  const negative = new Set(manifest.cases.flatMap((item) => item.nonTriggers));
  const missingPositive = RULE_CATALOG.flatMap((rule) =>
    rule.outcomes
      .filter(
        (outcome) => !positive.has(`${rule.id}:${outcome.classification}`),
      )
      .map((outcome) => `${rule.id}:${outcome.classification}`),
  );
  const missingNegative = RULE_CATALOG.filter(
    (rule) => !negative.has(rule.id),
  ).map((rule) => rule.id);
  expect({ missingPositive, missingNegative }).toEqual({
    missingPositive: [],
    missingNegative: [],
  });
});
