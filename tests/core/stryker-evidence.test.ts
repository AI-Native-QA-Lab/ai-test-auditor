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
  convertStrykerReportToEvidence,
  type StrykerMappableTest,
} from '../../src/core/stryker-evidence.js';

const testIdA = 'a'.repeat(64);
const testIdB = 'b'.repeat(64);
const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

function makeTestCase(
  overrides: Partial<StrykerMappableTest> & { testId: string; line: number },
): StrykerMappableTest {
  return {
    name: 'adds numbers',
    relativeFilePath: 'tests/math.test.ts',
    ...overrides,
  };
}

describe('convertStrykerReportToEvidence', () => {
  it('converts Stryker killed, survived, and timeout mutants into a valid v1.5 mutation envelope', () => {
    const strykerReport = {
      schemaVersion: '1.7',
      testFiles: {
        'tests/math.test.ts': {
          tests: [
            {
              id: 't1',
              name: 'adds numbers',
              location: { start: { line: 4, column: 1 } },
            },
          ],
        },
      },
      files: {
        'src/math.ts': {
          mutants: [
            {
              id: '1',
              mutatorName: 'ArithmeticOperator',
              status: 'Killed',
              killedBy: ['t1'],
              coveredBy: ['t1'],
              location: {
                start: { line: 2, column: 10 },
                end: { line: 2, column: 11 },
              },
            },
            {
              id: '2',
              mutatorName: 'EqualityOperator',
              status: 'Survived',
              coveredBy: ['t1'],
              location: {
                start: { line: 6, column: 5 },
                end: { line: 8, column: 6 },
              },
            },
            {
              id: '3',
              mutatorName: 'ConditionalExpression',
              status: 'Timeout',
              coveredBy: ['t1'],
              location: {
                start: { line: 10, column: 3 },
                end: { line: 10, column: 9 },
              },
            },
          ],
        },
      },
    };

    const envelope = convertStrykerReportToEvidence(strykerReport, [
      makeTestCase({ testId: testIdA, line: 4 }),
    ]);

    expect(parseEvidenceEnvelope(envelope)).toEqual(envelope);
    expect(envelope.producer).toEqual({
      kind: 'mutation',
      name: 'stryker-adapter',
      version: '1.7',
    });
    expect(envelope.records).toHaveLength(3);
    expect(envelope.records.map((r) => r.kind)).toEqual([
      'mutation.mutant_killed',
      'mutation.mutant_survived',
      'mutation.mutant_timeout',
    ]);
    expect(envelope.records[1]).toMatchObject({
      kind: 'mutation.mutant_survived',
      subject: { testId: testIdA },
      confidence: { level: 'high' },
      provenance: {
        sourcePath: 'src/math.ts',
        sourceLines: { start: 6, end: 8 },
      },
    });
  });

  it('conservatively skips unmatched or ambiguously matched Stryker tests without guessing testId', () => {
    const strykerReport = {
      schemaVersion: '1',
      testFiles: {
        'tests/math.test.ts': {
          tests: [
            {
              id: 't-ambig',
              name: 'same line',
              location: { start: { line: 4 } },
            },
            {
              id: 't-missing',
              name: 'unknown test',
              location: { start: { line: 99 } },
            },
          ],
        },
      },
      files: {
        'src/math.ts': {
          mutants: [
            {
              id: '1',
              mutatorName: 'BooleanLiteral',
              status: 'Survived',
              coveredBy: ['t-ambig', 't-missing'],
            },
          ],
        },
      },
    };

    const envelope = convertStrykerReportToEvidence(strykerReport, [
      makeTestCase({ testId: testIdA, line: 4, name: 'same line' }),
      makeTestCase({ testId: testIdB, line: 4, name: 'same line' }),
    ]);

    expect(envelope.records).toEqual([]);
  });

  it('matches Stryker testFiles entries by path suffix when report paths include a repo prefix', () => {
    const strykerReport = {
      schemaVersion: '1.7',
      testFiles: {
        '/workspace/repo/tests/math.test.ts': {
          tests: [
            {
              id: 't1',
              name: 'adds numbers',
              location: { start: { line: 4 } },
            },
          ],
        },
      },
      files: {
        'src/math.ts': {
          mutants: [
            {
              id: '1',
              mutatorName: 'ArithmeticOperator',
              status: 'Survived',
              coveredBy: ['t1'],
            },
          ],
        },
      },
    };

    const envelope = convertStrykerReportToEvidence(strykerReport, [
      makeTestCase({ testId: testIdA, line: 4 }),
    ]);

    expect(envelope.records).toHaveLength(1);
    expect(envelope.records[0]?.subject.testId).toBe(testIdA);
  });

  it('rejects malformed Stryker reports with EvidenceError', () => {
    expect(() => convertStrykerReportToEvidence(null, [])).toThrow(
      EvidenceError,
    );
    expect(() => convertStrykerReportToEvidence({}, [])).toThrow(EvidenceError);
    expect(() =>
      convertStrykerReportToEvidence(
        { files: { 'src/a.ts': { mutants: 'bad' } } },
        [],
      ),
    ).toThrow(EvidenceError);
  });

  it('flows end-to-end through CLI evidence-from-stryker into review --evidence', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ata-stryker-'));
    const outDir = await mkdtemp(join(tmpdir(), 'ata-stryker-out-'));
    tempDirs.push(dir, outDir);

    const testFile = join(dir, 'math.test.ts');
    await writeFile(
      testFile,
      "import { it, expect } from 'vitest';\nit('adds', () => {\n  expect(1 + 2).toBe(3);\n});\n",
      'utf8',
    );

    const reviewPath = join(outDir, 'review-v2.json');
    let reviewOut = '';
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
      { stdout: (chunk) => (reviewOut += chunk), stderr: () => {} },
    );
    expect(reviewExit).toBe(0);
    expect(reviewOut).toBe('');

    const strykerPath = join(outDir, 'stryker.json');
    await writeFile(
      strykerPath,
      JSON.stringify({
        schemaVersion: '1.7',
        testFiles: {
          'math.test.ts': {
            tests: [
              { id: 't1', name: 'adds', location: { start: { line: 2 } } },
            ],
          },
        },
        files: {
          'src/math.ts': {
            mutants: [
              {
                id: 'm1',
                mutatorName: 'ArithmeticOperator',
                status: 'Survived',
                coveredBy: ['t1'],
                location: { start: { line: 1 }, end: { line: 1 } },
              },
            ],
          },
        },
      }),
      'utf8',
    );

    const evidencePath = join(outDir, 'mutation-evidence.json');
    const convertExit = await runCli(
      [
        'evidence-from-stryker',
        strykerPath,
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
    expect(textOut).toContain('mutation.mutant_survived');
    expect(textOut).toContain('stryker-adapter@1.7');
  });
});
