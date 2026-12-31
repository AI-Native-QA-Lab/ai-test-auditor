import { Buffer } from 'node:buffer';
import { open } from 'node:fs/promises';
import type { AuditTestCase } from './types.js';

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
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|([+-])(\d{2}):(\d{2}))$/;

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
    !Object.hasOwn(envelope, 'generatedAt') ||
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
  let text: string;
  let handle;
  try {
    handle = await open(path, 'r');
  } catch {
    throw new EvidenceError(`Evidence file cannot be read: ${path}`);
  }
  try {
    let stats;
    try {
      stats = await handle.stat();
    } catch {
      throw new EvidenceError(`Evidence file cannot be read: ${path}`);
    }
    if (!stats.isFile()) {
      throw new EvidenceError(`Evidence path is not a regular file: ${path}`);
    }
    if (stats.size > EVIDENCE_LIMITS.maxFileBytes) {
      throw new EvidenceError(
        `Evidence file exceeds the ${EVIDENCE_LIMITS.maxFileBytes} byte limit: ${path}`,
      );
    }
    const maxBytes = EVIDENCE_LIMITS.maxFileBytes;
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    const chunkSize = 64 * 1024;
    while (true) {
      const remaining = maxBytes + 1 - totalBytes;
      const buf = Buffer.allocUnsafe(Math.min(chunkSize, remaining));
      let bytesRead: number;
      try {
        ({ bytesRead } = await handle.read(buf, 0, buf.length, null));
      } catch {
        throw new EvidenceError(`Evidence file cannot be read: ${path}`);
      }
      if (bytesRead === 0) break;
      totalBytes += bytesRead;
      if (totalBytes > maxBytes) {
        throw new EvidenceError(
          `Evidence file exceeds the ${EVIDENCE_LIMITS.maxFileBytes} byte limit: ${path}`,
        );
      }
      chunks.push(buf.subarray(0, bytesRead));
    }
    text = Buffer.concat(chunks, totalBytes).toString('utf8');
  } finally {
    await handle.close().catch(() => undefined);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new EvidenceError(`Evidence file is not valid JSON: ${path}`);
  }
  return parseEvidenceEnvelope(parsed);
}

export function validateEvidenceSubjects(
  envelopes: readonly EvidenceEnvelope[],
  tests: readonly (AuditTestCase | { readonly testId?: string })[],
): void {
  const knownTestIds = new Set<string>();
  for (const test of tests) {
    const testId = (test as { readonly testId?: unknown }).testId;
    if (typeof testId === 'string' && testId.length > 0) {
      knownTestIds.add(testId);
    }
  }
  for (const envelope of envelopes) {
    for (const record of envelope.records) {
      if (!knownTestIds.has(record.subject.testId)) {
        throw new EvidenceError(
          `Evidence record "${record.id}" references unknown testId: ${record.subject.testId}`,
        );
      }
    }
  }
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
  if (
    !Object.hasOwn(provenance, 'sourceLines') ||
    provenance.sourceLines === undefined
  ) {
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
  const proto: unknown = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    throw new EvidenceError(`${label} must be a plain object.`);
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
    if (!Object.hasOwn(value, key) || value[key] === undefined) {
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

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  switch (month) {
    case 2:
      return isLeapYear(year) ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

function requireGeneratedAt(value: unknown): string {
  if (typeof value !== 'string') {
    throw new EvidenceError(
      'Evidence generatedAt must be an RFC 3339 timestamp.',
    );
  }
  const match = rfc3339Pattern.exec(value);
  if (!match) {
    throw new EvidenceError(
      'Evidence generatedAt must be an RFC 3339 timestamp.',
    );
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const offsetHour = match[8] !== undefined ? Number(match[8]) : 0;
  const offsetMinute = match[9] !== undefined ? Number(match[9]) : 0;
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > daysInMonth(year, month) ||
    hour > 23 ||
    minute > 59 ||
    second > 59 ||
    offsetHour > 23 ||
    offsetMinute > 59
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

export interface MappableV2Test {
  readonly name: string;
  readonly line: number;
  readonly testId?: string;
  readonly relativeFilePath?: string;
}

export function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function normalizePosixPath(value: string): string {
  return value.replaceAll('\\', '/').replace(/^\.\//, '');
}

export function matchesRelativeFilePath(
  reportPath: string,
  relativePath: string,
): boolean {
  const normReport = normalizePosixPath(reportPath);
  const normRel = normalizePosixPath(relativePath);
  return normReport === normRel || normReport.endsWith(`/${normRel}`);
}

export function positiveInt(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1
    ? value
    : undefined;
}

export async function loadBoundedTextFile(
  filePath: string,
  label: string,
): Promise<string> {
  let handle;
  try {
    handle = await open(filePath, 'r');
  } catch (error) {
    throw new EvidenceError(
      `Failed to read ${label} "${filePath}": ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  try {
    const info = await handle.stat();
    if (!info.isFile()) {
      throw new EvidenceError(`${label} "${filePath}" must be a regular file.`);
    }
    if (info.size > EVIDENCE_LIMITS.maxFileBytes) {
      throw new EvidenceError(
        `${label} "${filePath}" exceeds max size of ${EVIDENCE_LIMITS.maxFileBytes} bytes.`,
      );
    }
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    const buffer = Buffer.allocUnsafe(64 * 1024);
    while (true) {
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, null);
      if (bytesRead === 0) break;
      totalBytes += bytesRead;
      if (totalBytes > EVIDENCE_LIMITS.maxFileBytes) {
        throw new EvidenceError(
          `${label} "${filePath}" exceeds max size of ${EVIDENCE_LIMITS.maxFileBytes} bytes.`,
        );
      }
      chunks.push(Buffer.from(buffer.subarray(0, bytesRead)));
    }
    return Buffer.concat(chunks, totalBytes).toString('utf8');
  } finally {
    await handle.close();
  }
}

export async function loadV2ReviewTests(
  reviewJsonPath: string,
): Promise<readonly MappableV2Test[]> {
  const raw = await loadBoundedTextFile(reviewJsonPath, 'v2 review JSON');
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch (error) {
    throw new EvidenceError(
      `Invalid JSON in v2 review JSON "${reviewJsonPath}": ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (
    !isPlainObject(parsed) ||
    parsed.schemaVersion !== '2' ||
    !Array.isArray(parsed.tests)
  ) {
    throw new EvidenceError(
      'Review input must be a schemaVersion "2" audit result with a "tests" array.',
    );
  }
  return parsed.tests as MappableV2Test[];
}
