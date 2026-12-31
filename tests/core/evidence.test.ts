import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  EvidenceError,
  loadEvidenceEnvelope,
  parseEvidenceEnvelope,
} from '../../src/core/evidence.js';

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

function validRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: 'mutant-123-survived',
    kind: 'mutation.survived',
    subject: { testId: 'abc123' },
    summary: 'Mutant survived.',
    confidence: { level: 'high' },
    provenance: {
      sourcePath: 'reports/mutation.json',
      sourceLines: { start: 10, end: 12 },
    },
    ...overrides,
  };
}

function validEnvelope(overrides: Record<string, unknown> = {}) {
  return {
    version: '1',
    producer: { kind: 'mutation', name: 'tool', version: '1.0.0' },
    records: [validRecord()],
    ...overrides,
  };
}

describe('evidence envelope validation', () => {
  it.each([
    'semantic',
    'mutation',
    'runtime',
    'coverage',
    'requirement',
    'change',
  ])('accepts a valid %s envelope', (kind) => {
    const envelope = parseEvidenceEnvelope({
      version: '1',
      producer: { kind, name: 'tool', version: '1.0.0' },
      records: [
        {
          id: 'r1',
          kind: `${kind}.observed`,
          subject: { testId: 't1' },
          summary: 'Observed.',
          confidence: { level: 'medium' },
          provenance: { sourcePath: 'reports/x.json' },
        },
      ],
    });
    expect(envelope.producer.kind).toBe(kind);
    expect(envelope.records).toHaveLength(1);
    expect(envelope.records[0]?.subject.testId).toBe('t1');
  });

  it('accepts optional envelope-level generatedAt and empty records', () => {
    const envelope = parseEvidenceEnvelope(
      validEnvelope({ generatedAt: '2026-12-31T00:00:00Z', records: [] }),
    );
    expect(envelope.generatedAt).toBe('2026-12-31T00:00:00Z');
    expect(envelope.records).toEqual([]);
  });

  it.each([
    ['null', null],
    ['an array', []],
    ['a string', 'evidence'],
  ])('rejects %s as an envelope', (_label, value) => {
    expect(() => parseEvidenceEnvelope(value)).toThrow(EvidenceError);
  });

  it.each([
    ['missing version', validEnvelope({ version: undefined })],
    ['version 2', validEnvelope({ version: '2' })],
    ['numeric version', validEnvelope({ version: 1 })],
    ['unknown top-level field', validEnvelope({ extra: true })],
    [
      'unknown producer field',
      validEnvelope({
        producer: { kind: 'mutation', name: 'tool', version: '1', extra: 1 },
      }),
    ],
    [
      'invalid producer kind',
      validEnvelope({ producer: { kind: 'ai', name: 'tool', version: '1' } }),
    ],
    [
      'empty producer name',
      validEnvelope({
        producer: { kind: 'mutation', name: '  ', version: '1' },
      }),
    ],
    [
      'overlong producer name',
      validEnvelope({
        producer: { kind: 'mutation', name: 'x'.repeat(129), version: '1' },
      }),
    ],
    ['invalid generatedAt', validEnvelope({ generatedAt: 'yesterday' })],
    [
      'non-existent calendar date in generatedAt (Feb 30)',
      validEnvelope({ generatedAt: '2026-02-30T00:00:00Z' }),
    ],
    [
      'non-leap Feb 29 in generatedAt',
      validEnvelope({ generatedAt: '2026-02-29T00:00:00Z' }),
    ],
    [
      'hour 24 in generatedAt',
      validEnvelope({ generatedAt: '2026-12-31T24:00:00Z' }),
    ],
    ['inherited prototype fields on envelope', Object.create(validEnvelope())],
    [
      'inherited prototype generatedAt',
      Object.assign(
        Object.create({ generatedAt: '2026-12-31T00:00:00Z' }),
        validEnvelope(),
      ),
    ],
    [
      'record-level generatedAt',
      validEnvelope({
        records: [validRecord({ generatedAt: '2026-12-31T00:00:00Z' })],
      }),
    ],
    ['records not an array', validEnvelope({ records: {} })],
    ['record not an object', validEnvelope({ records: ['x'] })],
    [
      'unknown record field',
      validEnvelope({ records: [validRecord({ extra: true })] }),
    ],
    ['empty record id', validEnvelope({ records: [validRecord({ id: ' ' })] })],
    [
      'overlong record id',
      validEnvelope({ records: [validRecord({ id: 'x'.repeat(129) })] }),
    ],
    [
      'duplicate record ids',
      validEnvelope({ records: [validRecord(), validRecord()] }),
    ],
    [
      'kind outside producer namespace',
      validEnvelope({ records: [validRecord({ kind: 'runtime.result' })] }),
    ],
    [
      'kind without suffix',
      validEnvelope({ records: [validRecord({ kind: 'mutation' })] }),
    ],
    [
      'missing subject',
      validEnvelope({ records: [validRecord({ subject: undefined })] }),
    ],
    [
      'v1 file/line subject',
      validEnvelope({
        records: [
          validRecord({ subject: { filePath: 'a.test.ts', startLine: 1 } }),
        ],
      }),
    ],
    [
      'subject with unknown field',
      validEnvelope({
        records: [
          validRecord({ subject: { testId: 't1', filePath: 'a.test.ts' } }),
        ],
      }),
    ],
    [
      'empty summary',
      validEnvelope({ records: [validRecord({ summary: '' })] }),
    ],
    [
      'overlong summary',
      validEnvelope({ records: [validRecord({ summary: 'x'.repeat(501) })] }),
    ],
    [
      'confidence rationale',
      validEnvelope({
        records: [
          validRecord({ confidence: { level: 'high', rationale: 'because' } }),
        ],
      }),
    ],
    [
      'invalid confidence level',
      validEnvelope({
        records: [validRecord({ confidence: { level: 'critical' } })],
      }),
    ],
    [
      'missing provenance',
      validEnvelope({ records: [validRecord({ provenance: undefined })] }),
    ],
    [
      'empty provenance sourcePath',
      validEnvelope({
        records: [validRecord({ provenance: { sourcePath: ' ' } })],
      }),
    ],
    [
      'inverted sourceLines',
      validEnvelope({
        records: [
          validRecord({
            provenance: {
              sourcePath: 'r.json',
              sourceLines: { start: 5, end: 2 },
            },
          }),
        ],
      }),
    ],
    [
      'non-integer sourceLines',
      validEnvelope({
        records: [
          validRecord({
            provenance: {
              sourcePath: 'r.json',
              sourceLines: { start: 1.5, end: 2 },
            },
          }),
        ],
      }),
    ],
  ])('rejects %s', (_label, value) => {
    expect(() => parseEvidenceEnvelope(value)).toThrow(EvidenceError);
  });

  it('rejects more than 10,000 records', () => {
    const records = Array.from({ length: 10_001 }, (_item, index) =>
      validRecord({ id: `r${index}` }),
    );
    expect(() => parseEvidenceEnvelope(validEnvelope({ records }))).toThrow(
      EvidenceError,
    );
  });
});

describe('evidence envelope loading', () => {
  async function tempFile(contents: string): Promise<string> {
    const dir = await mkdtemp(join(tmpdir(), 'ata-evidence-'));
    tempDirs.push(dir);
    const path = join(dir, 'evidence.json');
    await writeFile(path, contents);
    return path;
  }

  it('loads and validates an envelope file', async () => {
    const path = await tempFile(JSON.stringify(validEnvelope()));
    const envelope = await loadEvidenceEnvelope(path);
    expect(envelope.records[0]?.id).toBe('mutant-123-survived');
  });

  it('rejects invalid JSON and missing files as EvidenceError', async () => {
    const invalid = await tempFile('{not json');
    await expect(loadEvidenceEnvelope(invalid)).rejects.toBeInstanceOf(
      EvidenceError,
    );
    const dir = await mkdtemp(join(tmpdir(), 'ata-evidence-'));
    tempDirs.push(dir);
    await expect(
      loadEvidenceEnvelope(join(dir, 'missing.json')),
    ).rejects.toBeInstanceOf(EvidenceError);
  });

  it('rejects files over the 16 MiB limit', async () => {
    const path = await tempFile('x'.repeat(16 * 1024 * 1024 + 1));
    await expect(loadEvidenceEnvelope(path)).rejects.toBeInstanceOf(
      EvidenceError,
    );
  });

  it('rejects directories as non-regular files', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ata-evidence-dir-'));
    tempDirs.push(dir);
    await expect(loadEvidenceEnvelope(dir)).rejects.toThrow(
      /not a regular file|cannot be read/i,
    );
  });
});
