import { readFile, stat } from 'node:fs/promises';

export class EvidenceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EvidenceError';
  }
}

export type EvidenceProducerKind =
  'semantic' | 'mutation' | 'runtime' | 'coverage' | 'requirement' | 'change';

export type EvidenceConfidenceLevel = 'high' | 'medium' | 'low';

export interface EvidenceProducer {
  readonly kind: EvidenceProducerKind;
  readonly name: string;
  readonly version: string;
}

export interface EvidenceRecord {
  readonly id: string;
  readonly kind: string;
  readonly subject: { readonly testId: string };
  readonly summary: string;
  readonly confidence: { readonly level: EvidenceConfidenceLevel };
  readonly provenance: {
    readonly sourcePath: string;
    readonly sourceLines?: { readonly start: number; readonly end: number };
  };
}

export interface EvidenceEnvelope {
  readonly version: '1';
  readonly producer: EvidenceProducer;
  readonly generatedAt?: string;
  readonly records: readonly EvidenceRecord[];
}

export const EVIDENCE_LIMITS = {
  maxRecords: 10_000,
  maxIdLength: 128,
  maxSummaryLength: 500,
  maxProducerFieldLength: 128,
  maxFileBytes: 16 * 1024 * 1024,
} as const;

const producerKinds: ReadonlySet<string> = new Set([
  'semantic',
  'mutation',
  'runtime',
  'coverage',
  'requirement',
  'change',
]);

const confidenceLevels: ReadonlySet<string> = new Set([
  'high',
  'medium',
  'low',
]);

const rfc3339Pattern =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

export function parseEvidenceEnvelope(value: unknown): EvidenceEnvelope {
  const envelope = requireObject(value, 'Evidence envelope');
  requireExactKeys(
    envelope,
    ['version', 'producer', 'generatedAt', 'records'],
    ['version', 'producer', 'records'],
    'Evidence envelope',
  );
  if (envelope.version !== '1') {
    throw new EvidenceError('Evidence envelope version must be "1".');
  }
  const producer = parseProducer(envelope.producer);
  const generatedAt =
    envelope.generatedAt === undefined
      ? undefined
      : requireGeneratedAt(envelope.generatedAt);
  const records = parseRecords(envelope.records, producer.kind);
  return {
    version: '1',
    producer,
    ...(generatedAt === undefined ? {} : { generatedAt }),
    records,
  };
}

export async function loadEvidenceEnvelope(
  path: string,
): Promise<EvidenceEnvelope> {
  let size: number;
  try {
    size = (await stat(path)).size;
  } catch {
    throw new EvidenceError(`Evidence file cannot be read: ${path}`);
  }
  if (size > EVIDENCE_LIMITS.maxFileBytes) {
    throw new EvidenceError(
      `Evidence file exceeds the ${EVIDENCE_LIMITS.maxFileBytes} byte limit: ${path}`,
    );
  }
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch {
    throw new EvidenceError(`Evidence file cannot be read: ${path}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new EvidenceError(`Evidence file is not valid JSON: ${path}`);
  }
  return parseEvidenceEnvelope(parsed);
}

function parseProducer(value: unknown): EvidenceProducer {
  const producer = requireObject(value, 'Evidence producer');
  requireExactKeys(
    producer,
    ['kind', 'name', 'version'],
    ['kind', 'name', 'version'],
    'Evidence producer',
  );
  if (typeof producer.kind !== 'string' || !producerKinds.has(producer.kind)) {
    throw new EvidenceError(
      'Evidence producer kind must be one of semantic, mutation, runtime, coverage, requirement, change.',
    );
  }
  return {
    kind: producer.kind as EvidenceProducerKind,
    name: requireBoundedString(
      producer.name,
      'Evidence producer name',
      EVIDENCE_LIMITS.maxProducerFieldLength,
    ),
    version: requireBoundedString(
      producer.version,
      'Evidence producer version',
      EVIDENCE_LIMITS.maxProducerFieldLength,
    ),
  };
}

function parseRecords(
  value: unknown,
  producerKind: EvidenceProducerKind,
): EvidenceRecord[] {
  if (!Array.isArray(value)) {
    throw new EvidenceError('Evidence records must be an array.');
  }
  if (value.length > EVIDENCE_LIMITS.maxRecords) {
    throw new EvidenceError(
      `Evidence records exceed the ${EVIDENCE_LIMITS.maxRecords} record limit.`,
    );
  }
  const seenIds = new Set<string>();
  return value.map((record, index) => {
    const parsed = parseRecord(record, producerKind, index);
    if (seenIds.has(parsed.id)) {
      throw new EvidenceError(`Evidence record id is duplicated: ${parsed.id}`);
    }
    seenIds.add(parsed.id);
    return parsed;
  });
}

function parseRecord(
  value: unknown,
  producerKind: EvidenceProducerKind,
  index: number,
): EvidenceRecord {
  const label = `Evidence record at index ${index}`;
  const record = requireObject(value, label);
  requireExactKeys(
    record,
    ['id', 'kind', 'subject', 'summary', 'confidence', 'provenance'],
    ['id', 'kind', 'subject', 'summary', 'confidence', 'provenance'],
    label,
  );
  const id = requireBoundedString(
    record.id,
    `${label} id`,
    EVIDENCE_LIMITS.maxIdLength,
  );
  const kind = requireNonBlankString(record.kind, `${label} kind`);
  const namespace = `${producerKind}.`;
  if (
    !kind.startsWith(namespace) ||
    kind.length === namespace.length ||
    /\s/.test(kind)
  ) {
    throw new EvidenceError(
      `${label} kind must use the "${namespace}" namespace with a non-empty suffix.`,
    );
  }
  return {
    id,
    kind,
    subject: parseSubject(record.subject, label),
    summary: requireBoundedString(
      record.summary,
      `${label} summary`,
      EVIDENCE_LIMITS.maxSummaryLength,
    ),
    confidence: parseConfidence(record.confidence, label),
    provenance: parseProvenance(record.provenance, label),
  };
}

function parseSubject(
  value: unknown,
  label: string,
): { readonly testId: string } {
  const subject = requireObject(value, `${label} subject`);
  requireExactKeys(subject, ['testId'], ['testId'], `${label} subject`);
  return {
    testId: requireNonBlankString(subject.testId, `${label} subject testId`),
  };
}

function parseConfidence(
  value: unknown,
  label: string,
): { readonly level: EvidenceConfidenceLevel } {
  const confidence = requireObject(value, `${label} confidence`);
  requireExactKeys(confidence, ['level'], ['level'], `${label} confidence`);
  if (
    typeof confidence.level !== 'string' ||
    !confidenceLevels.has(confidence.level)
  ) {
    throw new EvidenceError(
      `${label} confidence level must be one of high, medium, low.`,
    );
  }
  return { level: confidence.level as EvidenceConfidenceLevel };
}

function parseProvenance(
  value: unknown,
  label: string,
): EvidenceRecord['provenance'] {
  const provenance = requireObject(value, `${label} provenance`);
  requireExactKeys(
    provenance,
    ['sourcePath', 'sourceLines'],
    ['sourcePath'],
    `${label} provenance`,
  );
  const sourcePath = requireNonBlankString(
    provenance.sourcePath,
    `${label} provenance sourcePath`,
  );
  if (provenance.sourceLines === undefined) {
    return { sourcePath };
  }
  const lines = requireObject(
    provenance.sourceLines,
    `${label} provenance sourceLines`,
  );
  requireExactKeys(
    lines,
    ['start', 'end'],
    ['start', 'end'],
    `${label} provenance sourceLines`,
  );
  const start = requireLineNumber(lines.start, `${label} sourceLines start`);
  const end = requireLineNumber(lines.end, `${label} sourceLines end`);
  if (start > end) {
    throw new EvidenceError(
      `${label} provenance sourceLines start must not exceed end.`,
    );
  }
  return { sourcePath, sourceLines: { start, end } };
}

function requireObject(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new EvidenceError(`${label} must be an object.`);
  }
  return value as Record<string, unknown>;
}

function requireExactKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
  required: readonly string[],
  label: string,
): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      throw new EvidenceError(`${label} contains unknown field: ${key}`);
    }
  }
  for (const key of required) {
    if (value[key] === undefined) {
      throw new EvidenceError(`${label} is missing required field: ${key}`);
    }
  }
}

function requireNonBlankString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EvidenceError(`${label} must be a non-empty string.`);
  }
  return value;
}

function requireBoundedString(
  value: unknown,
  label: string,
  maxLength: number,
): string {
  const text = requireNonBlankString(value, label);
  if (text.length > maxLength) {
    throw new EvidenceError(
      `${label} must be at most ${maxLength} characters.`,
    );
  }
  return text;
}

function requireGeneratedAt(value: unknown): string {
  if (
    typeof value !== 'string' ||
    !rfc3339Pattern.test(value) ||
    Number.isNaN(Date.parse(value))
  ) {
    throw new EvidenceError(
      'Evidence generatedAt must be an RFC 3339 timestamp.',
    );
  }
  return value;
}

function requireLineNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new EvidenceError(`${label} must be a positive integer.`);
  }
  return value;
}
