import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { auditPath, InputPathError } from '../../src/core/audit';
import { runBenchmark } from '../../src/core/benchmark';
import { scanFiles } from '../../src/core/scanner';

it('keeps intentionally invalid parser fixtures out of ordinary source scans', async () => {
  const fixture = resolve('benchmarks/v1/parser-invalid.fixture.ts');
  expect(await scanFiles('benchmarks')).not.toContain(fixture);
  await expect(auditPath(fixture)).rejects.toBeInstanceOf(InputPathError);
  const run = await runBenchmark('benchmarks/manifest.json');
  expect(
    run.cases.find((item) => item.id === 'v1-parser-invalid'),
  ).toMatchObject({
    status: 'passed',
    actualFindings: [{ ruleId: 'PARSER001', classification: 'INVALID' }],
  });
});
