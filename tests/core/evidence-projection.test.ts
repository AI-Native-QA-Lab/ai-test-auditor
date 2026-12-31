import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runCli } from '../../src/cli.js';
import {
  EvidenceError,
  parseEvidenceEnvelope,
  validateEvidenceSubjects,
} from '../../src/core/evidence.js';
import { renderText } from '../../src/reporters.js';
import { auditPath } from '../../src/core/audit.js';

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

async function createFixture(source: string) {
  const root = await realpath(
    await mkdtemp(join(tmpdir(), 'ata-evidence-proj-')),
  );
  tempDirs.push(root);
  const file = join(root, 'sample.test.ts');
  await writeFile(file, source, 'utf8');
  return { root, file };
}

async function run(args: string[]) {
  let stdout = '';
  let stderr = '';
  const code = await runCli(args, {
    stdout: (text) => {
      stdout += text;
    },
    stderr: (text) => {
      stderr += text;
    },
  });
  return { code, stdout, stderr };
}

async function getTestIds(file: string, root: string): Promise<string[]> {
  const json = await run([
    'review',
    file,
    '--format',
    'json',
    '--schema-version',
    '2',
    '--identity-root',
    root,
  ]);
  const parsed = JSON.parse(json.stdout) as {
    tests: Array<{ testId: string }>;
  };
  return parsed.tests.map((t) => t.testId);
}

describe('validateEvidenceSubjects', () => {
  it('accepts envelopes whose subject testIds exist in tests', () => {
    const envelope = parseEvidenceEnvelope({
      version: '1',
      producer: { kind: 'mutation', name: 'stryker', version: '8.0.0' },
      records: [
        {
          id: 'mut-1',
          kind: 'mutation.survived',
          subject: { testId: 'id-1' },
          summary: 'Mutant survived.',
          confidence: { level: 'high' },
          provenance: { sourcePath: 'reports/mutation.json' },
        },
      ],
    });
    expect(() =>
      validateEvidenceSubjects([envelope], [{ testId: 'id-1' }]),
    ).not.toThrow();
  });

  it('throws EvidenceError when any record references an unknown testId', () => {
    const envelope = parseEvidenceEnvelope({
      version: '1',
      producer: { kind: 'mutation', name: 'stryker', version: '8.0.0' },
      records: [
        {
          id: 'mut-1',
          kind: 'mutation.survived',
          subject: { testId: 'missing-id' },
          summary: 'Mutant survived.',
          confidence: { level: 'high' },
          provenance: { sourcePath: 'reports/mutation.json' },
        },
      ],
    });
    expect(() =>
      validateEvidenceSubjects([envelope], [{ testId: 'id-1' }]),
    ).toThrow(EvidenceError);
  });
});

describe('CLI --evidence projection and invariance', () => {
  const sampleSource = [
    "import { test, expect } from 'vitest';",
    "test('fake case', () => { expect(1).toBe(1); });",
    "test('unassessed case', () => { const value = compute(); expect(value).toBe(42); });",
  ].join('\n');

  it('projects valid evidence in English and Chinese text reports without altering static summary', async () => {
    const { root, file } = await createFixture(sampleSource);
    const [firstId, secondId] = await getTestIds(file, root);
    const evidencePath = join(root, 'mutation.evidence.json');
    await writeFile(
      evidencePath,
      JSON.stringify({
        version: '1',
        producer: { kind: 'mutation', name: 'stryker', version: '8.2.0' },
        records: [
          {
            id: 'mut-1',
            kind: 'mutation.survived',
            subject: { testId: firstId },
            summary: 'Mutant in src/math.ts survived.',
            confidence: { level: 'high' },
            provenance: {
              sourcePath: 'reports/mutation.json',
              sourceLines: { start: 10, end: 12 },
            },
          },
          {
            id: 'mut-2',
            kind: 'mutation.killed',
            subject: { testId: secondId },
            summary: 'Mutant in src/math.ts was killed.',
            confidence: { level: 'medium' },
            provenance: {
              sourcePath: 'reports/mutation.json',
            },
          },
        ],
      }),
      'utf8',
    );

    const baseResult = await auditPath(file, {
      schemaVersion: '2',
      identityRoot: root,
    });
    const baseTextEn = renderText(baseResult, 'en');
    const baseTextZh = renderText(baseResult, 'zh-CN');

    const en = await run([
      'review',
      file,
      '--format',
      'text',
      '--schema-version',
      '2',
      '--identity-root',
      root,
      '--evidence',
      evidencePath,
    ]);
    expect(en.code, en.stderr).toBe(1);
    expect(en.stdout).toContain('External evidence');
    expect(en.stdout).toContain('mutation.killed');
    expect(en.stdout).toContain('mutation.survived');
    expect(en.stdout).toContain('stryker@8.2.0 (mutation)');
    expect(en.stdout).toContain('high');
    expect(en.stdout).toContain('medium');
    expect(en.stdout).toContain('reports/mutation.json:10-12');
    expect(en.stdout).toContain('reports/mutation.json');
    expect(en.stdout).toContain(firstId!);
    expect(en.stdout).toContain(secondId!);
    expect(en.stdout).toContain('Mutant in src/math.ts survived.');
    expect(en.stdout).toContain('Mutant in src/math.ts was killed.');
    expect(en.stdout).toContain(
      'Classifications: FAKE 1 | WEAK 0 | INVALID 0 | UNASSESSED 1',
    );
    expect(en.stdout).toContain('Fake Test Ratio: 100.00% (1 / 1 assessed)');
    expect(en.stdout).toContain('Trust Score: 75/100');
    expect(baseTextEn).not.toContain('External evidence');

    const zh = await run([
      'review',
      file,
      '--format',
      'text',
      '--locale',
      'zh-CN',
      '--schema-version',
      '2',
      '--identity-root',
      root,
      '--evidence',
      evidencePath,
    ]);
    expect(zh.code, zh.stderr).toBe(1);
    expect(zh.stdout).toContain('外部证据');
    expect(zh.stdout).toContain('mutation.survived');
    expect(zh.stdout).toContain('stryker@8.2.0 (mutation)');
    expect(zh.stdout).toContain('reports/mutation.json:10-12');
    expect(zh.stdout).toContain(firstId!);
    expect(zh.stdout).toContain('Mutant in src/math.ts survived.');
    expect(zh.stdout).toContain(
      '虚假测试 1 | 待人工复核 0 | 无效源码 0 | 未评估 1',
    );
    expect(baseTextZh).not.toContain('外部证据');
  });

  it('supports repeatable --evidence flags across multiple files', async () => {
    const { root, file } = await createFixture(sampleSource);
    const [firstId, secondId] = await getTestIds(file, root);
    const firstEvidence = join(root, 'mutation.json');
    const secondEvidence = join(root, 'runtime.json');
    await writeFile(
      firstEvidence,
      JSON.stringify({
        version: '1',
        producer: { kind: 'mutation', name: 'stryker', version: '8.2.0' },
        records: [
          {
            id: 'mut-1',
            kind: 'mutation.survived',
            subject: { testId: firstId },
            summary: 'Mutant survived.',
            confidence: { level: 'high' },
            provenance: { sourcePath: 'reports/mutation.json' },
          },
        ],
      }),
      'utf8',
    );
    await writeFile(
      secondEvidence,
      JSON.stringify({
        version: '1',
        producer: { kind: 'runtime', name: 'vitest-runner', version: '3.0.0' },
        records: [
          {
            id: 'run-1',
            kind: 'runtime.result',
            subject: { testId: secondId },
            summary: 'Test passed in 12ms.',
            confidence: { level: 'low' },
            provenance: {
              sourcePath: 'reports/junit.xml',
              sourceLines: { start: 4, end: 6 },
            },
          },
        ],
      }),
      'utf8',
    );

    const result = await run([
      'review',
      file,
      '--format',
      'text',
      '--schema-version',
      '2',
      '--identity-root',
      root,
      '--evidence',
      firstEvidence,
      '--evidence',
      secondEvidence,
    ]);
    expect(result.code, result.stderr).toBe(1);
    expect(result.stdout).toContain('mutation.survived');
    expect(result.stdout).toContain('runtime.result');
    expect(result.stdout).toContain('stryker@8.2.0 (mutation)');
    expect(result.stdout).toContain('vitest-runner@3.0.0 (runtime)');
    expect(result.stdout).toContain('reports/junit.xml:4-6');
    expect(result.stdout).toContain('Test passed in 12ms.');
  });

  it('handles an empty-records valid envelope cleanly in text output', async () => {
    const { root, file } = await createFixture(sampleSource);
    const emptyEvidence = join(root, 'empty.json');
    await writeFile(
      emptyEvidence,
      JSON.stringify({
        version: '1',
        producer: { kind: 'coverage', name: 'v8', version: '1.0.0' },
        records: [],
      }),
      'utf8',
    );

    const en = await run([
      'review',
      file,
      '--format',
      'text',
      '--schema-version',
      '2',
      '--identity-root',
      root,
      '--evidence',
      emptyEvidence,
    ]);
    expect(en.code, en.stderr).toBe(1);
    expect(en.stdout).toContain('External evidence');
    expect(en.stdout).toMatch(/no external evidence records/i);

    const zh = await run([
      'review',
      file,
      '--format',
      'text',
      '--locale',
      'zh-CN',
      '--schema-version',
      '2',
      '--identity-root',
      root,
      '--evidence',
      emptyEvidence,
    ]);
    expect(zh.code, zh.stderr).toBe(1);
    expect(zh.stdout).toContain('外部证据');
    expect(zh.stdout).toContain('未提供外部证据记录');
  });

  it('fails closed with exit 2 for unknown testId, missing --schema-version 2, and output collision', async () => {
    const { root, file } = await createFixture(sampleSource);
    const [firstId] = await getTestIds(file, root);

    const unknownSubjectPath = join(root, 'unknown.json');
    await writeFile(
      unknownSubjectPath,
      JSON.stringify({
        version: '1',
        producer: { kind: 'mutation', name: 'stryker', version: '8.2.0' },
        records: [
          {
            id: 'mut-unknown',
            kind: 'mutation.survived',
            subject: { testId: '0'.repeat(64) },
            summary: 'Unknown subject.',
            confidence: { level: 'high' },
            provenance: { sourcePath: 'reports/mutation.json' },
          },
        ],
      }),
      'utf8',
    );

    const unknownRes = await run([
      'review',
      file,
      '--format',
      'text',
      '--schema-version',
      '2',
      '--identity-root',
      root,
      '--evidence',
      unknownSubjectPath,
    ]);
    expect(unknownRes.code).toBe(2);
    expect(unknownRes.stderr).toMatch(/unknown testId/i);

    const validEvidencePath = join(root, 'valid.json');
    const originalEvidenceBytes = JSON.stringify({
      version: '1',
      producer: { kind: 'mutation', name: 'stryker', version: '8.2.0' },
      records: [
        {
          id: 'mut-1',
          kind: 'mutation.survived',
          subject: { testId: firstId },
          summary: 'Mutant survived.',
          confidence: { level: 'high' },
          provenance: { sourcePath: 'reports/mutation.json' },
        },
      ],
    });
    await writeFile(validEvidencePath, originalEvidenceBytes, 'utf8');

    const missingV2 = await run([
      'review',
      file,
      '--format',
      'text',
      '--evidence',
      validEvidencePath,
    ]);
    expect(missingV2.code).toBe(2);
    expect(missingV2.stderr).toContain('Evidence requires --schema-version 2.');

    const collisionRes = await run([
      'review',
      file,
      '--format',
      'text',
      '--schema-version',
      '2',
      '--identity-root',
      root,
      '--evidence',
      validEvidencePath,
      '--output',
      validEvidencePath,
    ]);
    expect(collisionRes.code).toBe(2);
    expect(collisionRes.stderr).toMatch(/conflicts with input/i);
    expect(await readFile(validEvidencePath, 'utf8')).toBe(
      originalEvidenceBytes,
    );
  });

  it('keeps --format json output and exit code byte-identical with and without --evidence', async () => {
    const { root, file } = await createFixture(sampleSource);
    const [firstId] = await getTestIds(file, root);
    const evidencePath = join(root, 'evidence.json');
    await writeFile(
      evidencePath,
      JSON.stringify({
        version: '1',
        producer: { kind: 'semantic', name: 'reviewer', version: '1.0.0' },
        records: [
          {
            id: 'sem-1',
            kind: 'semantic.oracle-gap',
            subject: { testId: firstId },
            summary: 'Assertion does not verify domain state.',
            confidence: { level: 'medium' },
            provenance: { sourcePath: 'reports/semantic.json' },
          },
        ],
      }),
      'utf8',
    );

    const withoutEvidence = await run([
      'review',
      file,
      '--format',
      'json',
      '--schema-version',
      '2',
      '--identity-root',
      root,
    ]);
    const withEvidence = await run([
      'review',
      file,
      '--format',
      'json',
      '--schema-version',
      '2',
      '--identity-root',
      root,
      '--evidence',
      evidencePath,
    ]);

    expect(withEvidence.code).toBe(withoutEvidence.code);
    expect(withEvidence.code).toBe(1);
    expect(withEvidence.stdout).toBe(withoutEvidence.stdout);
    expect(withEvidence.stderr).toBe('');

    const cleanFixture = await createFixture(
      "import { test, expect } from 'vitest';\ntest('ok', () => { const r = runWork(); expect(r).toBe('done'); });",
    );
    const [cleanId] = await getTestIds(cleanFixture.file, cleanFixture.root);
    const cleanEvidence = join(cleanFixture.root, 'clean-evidence.json');
    await writeFile(
      cleanEvidence,
      JSON.stringify({
        version: '1',
        producer: { kind: 'runtime', name: 'runner', version: '1.0.0' },
        records: [
          {
            id: 'run-1',
            kind: 'runtime.failed',
            subject: { testId: cleanId },
            summary: 'Runtime failure observed externally.',
            confidence: { level: 'high' },
            provenance: { sourcePath: 'reports/runtime.json' },
          },
        ],
      }),
      'utf8',
    );

    const cleanWithout = await run([
      'review',
      cleanFixture.file,
      '--format',
      'json',
      '--schema-version',
      '2',
      '--identity-root',
      cleanFixture.root,
    ]);
    const cleanWith = await run([
      'review',
      cleanFixture.file,
      '--format',
      'json',
      '--schema-version',
      '2',
      '--identity-root',
      cleanFixture.root,
      '--evidence',
      cleanEvidence,
    ]);

    expect(cleanWith.code).toBe(0);
    expect(cleanWith.code).toBe(cleanWithout.code);
    expect(cleanWith.stdout).toBe(cleanWithout.stdout);
  });

  it('keeps --schema-version 2 --format text exit code identical with and without --evidence', async () => {
    const { root, file } = await createFixture(sampleSource);
    const [firstId] = await getTestIds(file, root);
    const evidencePath = join(root, 'text-invariance.json');
    await writeFile(
      evidencePath,
      JSON.stringify({
        version: '1',
        producer: { kind: 'mutation', name: 'stryker', version: '8.2.0' },
        records: [
          {
            id: 'mut-1',
            kind: 'mutation.survived',
            subject: { testId: firstId },
            summary: 'Line one\nLine two',
            confidence: { level: 'high' },
            provenance: { sourcePath: 'reports/mutation.json' },
          },
        ],
      }),
      'utf8',
    );

    const withoutEvidence = await run([
      'review',
      file,
      '--format',
      'text',
      '--schema-version',
      '2',
      '--identity-root',
      root,
    ]);
    const withEvidence = await run([
      'review',
      file,
      '--format',
      'text',
      '--schema-version',
      '2',
      '--identity-root',
      root,
      '--evidence',
      evidencePath,
    ]);
    expect(withoutEvidence.code, withoutEvidence.stderr).toBe(1);
    expect(withEvidence.code, withEvidence.stderr).toBe(withoutEvidence.code);
    expect(withEvidence.stdout).toContain('Summary: Line one Line two');
  });

  it('rejects --evidence colliding with explicit input or discovered test files', async () => {
    const { root, file } = await createFixture(sampleSource);
    const explicitCollision = await run([
      'review',
      file,
      '--format',
      'text',
      '--schema-version',
      '2',
      '--identity-root',
      root,
      '--evidence',
      file,
    ]);
    expect(explicitCollision.code).toBe(2);
    expect(explicitCollision.stderr).toMatch(/conflicts with/i);

    const discoveredCollision = await run([
      'review',
      root,
      '--format',
      'text',
      '--schema-version',
      '2',
      '--identity-root',
      root,
      '--evidence',
      file,
    ]);
    expect(discoveredCollision.code).toBe(2);
    expect(discoveredCollision.stderr).toMatch(/conflicts with/i);
  });

  it('rejects duplicate --evidence paths pointing to the same file', async () => {
    const { root, file } = await createFixture(sampleSource);
    const [firstId] = await getTestIds(file, root);
    const evidencePath = join(root, 'dup.json');
    await writeFile(
      evidencePath,
      JSON.stringify({
        version: '1',
        producer: { kind: 'mutation', name: 'stryker', version: '8.2.0' },
        records: [
          {
            id: 'mut-1',
            kind: 'mutation.survived',
            subject: { testId: firstId },
            summary: 'Mutant survived.',
            confidence: { level: 'high' },
            provenance: { sourcePath: 'reports/mutation.json' },
          },
        ],
      }),
      'utf8',
    );
    const res = await run([
      'review',
      file,
      '--format',
      'text',
      '--schema-version',
      '2',
      '--identity-root',
      root,
      '--evidence',
      evidencePath,
      '--evidence',
      evidencePath,
    ]);
    expect(res.code).toBe(2);
    expect(res.stderr).toMatch(/duplicate/i);
  });

  it('merges same-kind records across files in deterministic order regardless of flag order or generatedAt', async () => {
    const { root, file } = await createFixture(sampleSource);
    const [firstId, secondId] = await getTestIds(file, root);
    const evA = join(root, 'a.json');
    const evB = join(root, 'b.json');
    await writeFile(
      evA,
      JSON.stringify({
        version: '1',
        producer: { kind: 'mutation', name: 'tool-a', version: '1.0.0' },
        generatedAt: '2026-12-31T00:00:00Z',
        records: [
          {
            id: 'rec-z',
            kind: 'mutation.survived',
            subject: { testId: secondId },
            summary: 'Second survived.',
            confidence: { level: 'high' },
            provenance: { sourcePath: 'reports/a.json' },
          },
        ],
      }),
      'utf8',
    );
    await writeFile(
      evB,
      JSON.stringify({
        version: '1',
        producer: { kind: 'mutation', name: 'tool-b', version: '2.0.0' },
        generatedAt: '2026-12-30T12:00:00Z',
        records: [
          {
            id: 'rec-a',
            kind: 'mutation.survived',
            subject: { testId: firstId },
            summary: 'First survived.',
            confidence: { level: 'low' },
            provenance: { sourcePath: 'reports/b.json' },
          },
        ],
      }),
      'utf8',
    );

    const ab = await run([
      'review',
      file,
      '--format',
      'text',
      '--schema-version',
      '2',
      '--identity-root',
      root,
      '--evidence',
      evA,
      '--evidence',
      evB,
    ]);
    const ba = await run([
      'review',
      file,
      '--format',
      'text',
      '--schema-version',
      '2',
      '--identity-root',
      root,
      '--evidence',
      evB,
      '--evidence',
      evA,
    ]);
    expect(ab.code).toBe(1);
    expect(ba.code).toBe(1);
    expect(ab.stdout).toBe(ba.stdout);
    expect(ab.stdout.match(/\[mutation\.survived\]/g)).toHaveLength(1);
  });

  it('handles parser-diagnostic (INVALID) state with empty and non-empty --evidence', async () => {
    const { root, file } = await createFixture('test("broken", () => {');
    const emptyEvidence = join(root, 'empty.json');
    await writeFile(
      emptyEvidence,
      JSON.stringify({
        version: '1',
        producer: { kind: 'coverage', name: 'v8', version: '1.0.0' },
        records: [],
      }),
      'utf8',
    );

    const emptyRes = await run([
      'review',
      file,
      '--format',
      'text',
      '--schema-version',
      '2',
      '--identity-root',
      root,
      '--evidence',
      emptyEvidence,
    ]);
    expect(emptyRes.code).toBe(2);
    expect(emptyRes.stdout).toContain('PARSER001');
    expect(emptyRes.stdout).toContain('External evidence');

    const nonEmptyEvidence = join(root, 'non-empty.json');
    await writeFile(
      nonEmptyEvidence,
      JSON.stringify({
        version: '1',
        producer: { kind: 'mutation', name: 'stryker', version: '8.0.0' },
        records: [
          {
            id: 'mut-1',
            kind: 'mutation.survived',
            subject: { testId: '0'.repeat(64) },
            summary: 'Orphan subject.',
            confidence: { level: 'high' },
            provenance: { sourcePath: 'reports/mutation.json' },
          },
        ],
      }),
      'utf8',
    );
    const invalidRes = await run([
      'review',
      file,
      '--format',
      'json',
      '--schema-version',
      '2',
      '--identity-root',
      root,
      '--evidence',
      nonEmptyEvidence,
    ]);
    expect(invalidRes.code).toBe(2);
    expect(invalidRes.stdout).toBe('');
    expect(invalidRes.stderr).toMatch(/unknown testId/i);
  });

  it('preserves end-to-end review -> decision -> gate invariance with and without --evidence', async () => {
    const { root, file } = await createFixture(
      "import { test, expect } from 'vitest';\ntest('clean', () => { const r = compute(); expect(r).toBe(42); });",
    );
    const [testId] = await getTestIds(file, root);
    const evidencePath = join(root, 'high-risk.json');
    await writeFile(
      evidencePath,
      JSON.stringify({
        version: '1',
        producer: { kind: 'mutation', name: 'stryker', version: '8.2.0' },
        records: [
          {
            id: 'mut-high',
            kind: 'mutation.survived',
            subject: { testId },
            summary: 'High-confidence mutant survived.',
            confidence: { level: 'high' },
            provenance: { sourcePath: 'reports/mutation.json' },
          },
        ],
      }),
      'utf8',
    );

    const reviewWithout = await run([
      'review',
      file,
      '--format',
      'json',
      '--schema-version',
      '2',
      '--identity-root',
      root,
    ]);
    const reviewWith = await run([
      'review',
      file,
      '--format',
      'json',
      '--schema-version',
      '2',
      '--identity-root',
      root,
      '--evidence',
      evidencePath,
    ]);
    expect(reviewWith.code).toBe(0);
    expect(reviewWith.stdout).toBe(reviewWithout.stdout);

    const gatePolicyPath = join(root, 'gate-policy.json');
    await writeFile(
      gatePolicyPath,
      JSON.stringify({
        version: '1',
        id: 'fake-only-gate',
        mode: 'gate',
        blockOn: ['FAKE'],
      }),
      'utf8',
    );
    const envelopeWithoutPath = join(root, 'envelope-without.json');
    const envelopeWithPath = join(root, 'envelope-with.json');
    const parsedWithout = JSON.parse(reviewWithout.stdout) as {
      tests: unknown;
      findings: unknown;
      summary: unknown;
    };
    const parsedWith = JSON.parse(reviewWith.stdout) as {
      tests: unknown;
      findings: unknown;
      summary: unknown;
    };
    await writeFile(
      envelopeWithoutPath,
      JSON.stringify({
        version: '2',
        audit: {
          tests: parsedWithout.tests,
          findings: parsedWithout.findings,
          summary: parsedWithout.summary,
        },
      }),
      'utf8',
    );
    await writeFile(
      envelopeWithPath,
      JSON.stringify({
        version: '2',
        audit: {
          tests: parsedWith.tests,
          findings: parsedWith.findings,
          summary: parsedWith.summary,
        },
      }),
      'utf8',
    );

    const decisionWithout = await run(['decision', envelopeWithoutPath]);
    const decisionWith = await run(['decision', envelopeWithPath]);
    expect(decisionWith.code).toBe(0);
    expect(decisionWith.code).toBe(decisionWithout.code);
    expect(decisionWith.stdout).toBe(decisionWithout.stdout);

    const gateWithout = await run([
      'gate',
      gatePolicyPath,
      envelopeWithoutPath,
    ]);
    const gateWith = await run(['gate', gatePolicyPath, envelopeWithPath]);
    expect(gateWith.code).toBe(0);
    expect(gateWith.code).toBe(gateWithout.code);
    expect(gateWith.stdout).toBe(gateWithout.stdout);
  });

  it('projects bilingual HTML evidence sections with escaping, empty state, and parser-diagnostic state', async () => {
    const { root, file } = await createFixture(sampleSource);
    const [firstId] = await getTestIds(file, root);
    const evidencePath = join(root, 'html-evidence.json');
    await writeFile(
      evidencePath,
      JSON.stringify({
        version: '1',
        producer: {
          kind: 'mutation',
          name: 'stryker<script>',
          version: '8.2.0',
        },
        records: [
          {
            id: 'mut-"1"',
            kind: 'mutation.survived',
            subject: { testId: firstId },
            summary:
              'Mutant <img src=x onerror=alert(1)> survived & persisted.',
            confidence: { level: 'high' },
            provenance: {
              sourcePath: 'reports/mutation.json',
              sourceLines: { start: 10, end: 12 },
            },
          },
        ],
      }),
      'utf8',
    );

    const htmlOutEn = join(root, 'report-en.html');
    const enRes = await run([
      'review',
      file,
      '--format',
      'html',
      '--schema-version',
      '2',
      '--identity-root',
      root,
      '--evidence',
      evidencePath,
      '--output',
      htmlOutEn,
    ]);
    expect(enRes.code, enRes.stderr).toBe(1);
    const htmlEn = await readFile(htmlOutEn, 'utf8');
    expect(htmlEn).toContain('id="external-evidence"');
    expect(htmlEn).toContain('External evidence (advisory only)');
    expect(htmlEn).toContain('mutation.survived');
    expect(htmlEn).toContain('stryker&lt;script&gt;@8.2.0 (mutation)');
    expect(htmlEn).toContain(
      'Mutant &lt;img src=x onerror=alert(1)&gt; survived &amp; persisted.',
    );
    expect(htmlEn).not.toContain('<script>alert');
    expect(htmlEn).not.toContain('<img src=x');
    expect(htmlEn).toContain('reports/mutation.json:10-12');
    expect(htmlEn).toContain(firstId!);

    const htmlOutZh = join(root, 'report-zh.html');
    const zhRes = await run([
      'review',
      file,
      '--format',
      'html',
      '--locale',
      'zh-CN',
      '--schema-version',
      '2',
      '--identity-root',
      root,
      '--evidence',
      evidencePath,
      '--output',
      htmlOutZh,
    ]);
    expect(zhRes.code, zhRes.stderr).toBe(1);
    const htmlZh = await readFile(htmlOutZh, 'utf8');
    expect(htmlZh).toContain('外部证据（仅供参考）');
    expect(htmlZh).toContain('mutation.survived');

    const emptyEvidence = join(root, 'empty-html.json');
    await writeFile(
      emptyEvidence,
      JSON.stringify({
        version: '1',
        producer: { kind: 'coverage', name: 'v8', version: '1.0.0' },
        records: [],
      }),
      'utf8',
    );
    const brokenFixture = await createFixture('test("broken", () => {');
    const brokenHtmlOut = join(brokenFixture.root, 'broken.html');
    const brokenRes = await run([
      'review',
      brokenFixture.file,
      '--format',
      'html',
      '--schema-version',
      '2',
      '--identity-root',
      brokenFixture.root,
      '--evidence',
      emptyEvidence,
      '--output',
      brokenHtmlOut,
    ]);
    expect(brokenRes.code).toBe(2);
    const brokenHtml = await readFile(brokenHtmlOut, 'utf8');
    expect(brokenHtml).toContain('PARSER001');
    expect(brokenHtml).toContain('No external evidence records were supplied.');
  });
});
