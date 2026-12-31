import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runCli } from '../../src/cli.js';
import {
  EvidenceError,
  parseEvidenceEnvelope,
} from '../../src/core/evidence.js';
import {
  convertRuntimeReportToEvidence,
  type RuntimeMappableTest,
} from '../../src/core/runtime-evidence.js';

const testIdA = 'a'.repeat(64);
const testIdB = 'b'.repeat(64);
const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

function makeTest(
  overrides: Partial<RuntimeMappableTest> & { testId: string; line: number },
): RuntimeMappableTest {
  return {
    name: 'adds numbers',
    relativeFilePath: 'tests/math.test.ts',
    ...overrides,
  };
}

describe('convertRuntimeReportToEvidence', () => {
  it('converts Vitest/Jest JSON passed, failed, and skipped results into a valid v1.5 runtime envelope', () => {
    const report = {
      success: false,
      testResults: [
        {
          name: '/repo/tests/math.test.ts',
          assertionResults: [
            {
              title: 'adds numbers',
              status: 'passed',
              location: { line: 4, column: 1 },
            },
            {
              title: 'subtracts numbers',
              status: 'failed',
              location: { line: 8, column: 1 },
            },
            {
              title: 'pending case',
              status: 'skipped',
              location: { line: 12, column: 1 },
            },
          ],
        },
      ],
    };

    const envelope = convertRuntimeReportToEvidence(report, [
      makeTest({ testId: testIdA, line: 4, name: 'adds numbers' }),
      makeTest({ testId: testIdB, line: 8, name: 'subtracts numbers' }),
      makeTest({ testId: 'c'.repeat(64), line: 12, name: 'pending case' }),
    ]);

    expect(parseEvidenceEnvelope(envelope)).toEqual(envelope);
    expect(envelope.producer).toEqual({
      kind: 'runtime',
      name: 'vitest-jest-adapter',
      version: '1',
    });
    expect(envelope.records.map((r) => r.kind)).toEqual([
      'runtime.test_passed',
      'runtime.test_failed',
      'runtime.test_skipped',
    ]);
    expect(envelope.records[1]).toMatchObject({
      kind: 'runtime.test_failed',
      subject: { testId: testIdB },
      confidence: { level: 'high' },
      provenance: {
        sourcePath: 'tests/math.test.ts',
        sourceLines: { start: 8, end: 8 },
      },
    });
  });

  it('conservatively skips unmatched or ambiguous runtime entries without guessing testId', () => {
    const report = {
      testResults: [
        {
          name: 'tests/math.test.ts',
          assertionResults: [
            { title: 'dup', status: 'passed', location: { line: 4 } },
            { title: 'missing', status: 'failed', location: { line: 99 } },
          ],
        },
      ],
    };

    const envelope = convertRuntimeReportToEvidence(report, [
      makeTest({ testId: testIdA, line: 4, name: 'dup' }),
      makeTest({ testId: testIdB, line: 4, name: 'dup' }),
    ]);

    expect(envelope.records).toEqual([]);
  });

  it('rejects malformed runtime reports with EvidenceError', () => {
    expect(() => convertRuntimeReportToEvidence(null, [])).toThrow(
      EvidenceError,
    );
    expect(() => convertRuntimeReportToEvidence({}, [])).toThrow(EvidenceError);
    expect(() =>
      convertRuntimeReportToEvidence(
        { testResults: [{ name: 'a.test.ts', assertionResults: 'bad' }] },
        [],
      ),
    ).toThrow(EvidenceError);
  });

  it('flows end-to-end through CLI evidence-from-runtime into review --evidence', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ata-runtime-'));
    const outDir = await mkdtemp(join(tmpdir(), 'ata-runtime-out-'));
    tempDirs.push(dir, outDir);

    await writeFile(
      join(dir, 'math.test.ts'),
      "import { it, expect } from 'vitest';\nit('adds', () => {\n  expect(1 + 2).toBe(3);\n});\n",
      'utf8',
    );

    const reviewPath = join(outDir, 'review-v2.json');
    const reviewExit = await runCli(
      [
        'review',
        dir,
        '--format',
        'json',
        '--schema-version',
        '2',
        '--identity-root',
        dir,
        '--output',
        reviewPath,
      ],
      { stdout: () => {}, stderr: () => {} },
    );
    expect(reviewExit).toBe(0);

    const runtimeReportPath = join(outDir, 'vitest-report.json');
    await writeFile(
      runtimeReportPath,
      JSON.stringify({
        testResults: [
          {
            name: join(dir, 'math.test.ts'),
            assertionResults: [
              { title: 'adds', status: 'passed', location: { line: 2 } },
            ],
          },
        ],
      }),
      'utf8',
    );

    const evidencePath = join(outDir, 'runtime-evidence.json');
    const convertExit = await runCli(
      [
        'evidence-from-runtime',
        runtimeReportPath,
        '--review',
        reviewPath,
        '--output',
        evidencePath,
      ],
      { stdout: () => {}, stderr: () => {} },
    );
    expect(convertExit).toBe(0);

    let textOut = '';
    const projectedExit = await runCli(
      [
        'review',
        dir,
        '--format',
        'text',
        '--schema-version',
        '2',
        '--identity-root',
        dir,
        '--evidence',
        evidencePath,
      ],
      { stdout: (chunk) => (textOut += chunk), stderr: () => {} },
    );
    expect(projectedExit).toBe(0);
    expect(textOut).toContain('runtime.test_passed');
    expect(textOut).toContain('vitest-jest-adapter@1');
  });
});
