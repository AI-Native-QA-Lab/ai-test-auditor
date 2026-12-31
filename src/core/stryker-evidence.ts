import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { open } from 'node:fs/promises';
import {
  EVIDENCE_LIMITS,
  EvidenceError,
  parseEvidenceEnvelope,
  type EvidenceConfidenceLevel,
  type EvidenceEnvelope,
  type EvidenceRecord,
} from './evidence.js';

interface StrykerLocation {
  readonly start?: { readonly line?: unknown };
  readonly end?: { readonly line?: unknown };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function normalizePosixPath(value: string): string {
  return value.replaceAll('\\', '/').replace(/^\.\//, '');
}

function positiveInt(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1
    ? value
    : undefined;
}

function parseSourceLines(
  location: unknown,
): { readonly start: number; readonly end: number } | undefined {
  if (!isPlainObject(location)) {
    return undefined;
  }
  const loc = location as StrykerLocation;
  const start = isPlainObject(loc.start)
    ? positiveInt(loc.start.line)
    : undefined;
  if (start === undefined) {
    return undefined;
  }
  const end = isPlainObject(loc.end) ? positiveInt(loc.end.line) : start;
  return { start, end: end !== undefined && end >= start ? end : start };
}

export interface StrykerMappableTest {
  readonly name: string;
  readonly line: number;
  readonly testId?: string;
  readonly relativeFilePath?: string;
}

function buildStrykerTestIdMap(
  testFiles: unknown,
  tests: readonly StrykerMappableTest[],
): Map<string, string> {
  const result = new Map<string, string>();
  if (!isPlainObject(testFiles)) {
    return result;
  }
  const v2Tests = tests.filter(
    (
      test,
    ): test is StrykerMappableTest & {
      testId: string;
      relativeFilePath: string;
    } =>
      typeof test.testId === 'string' &&
      test.testId.length > 0 &&
      typeof test.relativeFilePath === 'string',
  );
  for (const [rawPath, fileEntry] of Object.entries(testFiles)) {
    if (!isPlainObject(fileEntry) || !Array.isArray(fileEntry.tests)) {
      continue;
    }
    const normalizedPath = normalizePosixPath(rawPath);
    const sameFile = v2Tests.filter(
      (test) => normalizePosixPath(test.relativeFilePath) === normalizedPath,
    );
    if (sameFile.length === 0) {
      continue;
    }
    for (const entry of fileEntry.tests) {
      if (!isPlainObject(entry) || typeof entry.id !== 'string' || !entry.id) {
        continue;
      }
      const startLine = parseSourceLines(entry.location)?.start;
      let matches =
        startLine !== undefined
          ? sameFile.filter((test) => test.line === startLine)
          : [];
      if (matches.length === 0 && typeof entry.name === 'string') {
        matches = sameFile.filter((test) => test.name === entry.name);
      }
      if (matches.length === 1) {
        result.set(entry.id, matches[0].testId);
      }
    }
  }
  return result;
}

function mapMutantStatus(
  status: string,
  killedByTest: boolean,
): { kind: string; confidence: EvidenceConfidenceLevel } | undefined {
  if (status === 'Killed' && killedByTest) {
    return { kind: 'mutation.mutant_killed', confidence: 'high' };
  }
  if (status === 'Survived' || status === 'NoCoverage') {
    return { kind: 'mutation.mutant_survived', confidence: 'high' };
  }
  if (status === 'Timeout') {
    return { kind: 'mutation.mutant_timeout', confidence: 'medium' };
  }
  return undefined;
}

function makeRecordId(
  sourcePath: string,
  mutantId: string,
  testId: string,
): string {
  const raw = `stryker:${sourcePath}:${mutantId}:${testId.slice(0, 12)}`;
  if (raw.length <= EVIDENCE_LIMITS.maxIdLength) {
    return raw;
  }
  const digest = createHash('sha256').update(raw).digest('hex').slice(0, 32);
  return `stryker:${digest}:${testId.slice(0, 12)}`;
}

function makeSummary(
  status: string,
  mutatorName: string,
  sourcePath: string,
  sourceLines?: { readonly start: number; readonly end: number },
): string {
  const loc = sourceLines ? `${sourcePath}:${sourceLines.start}` : sourcePath;
  const text = `Stryker mutant ${status} (${mutatorName}) at ${loc}`;
  return text.length <= EVIDENCE_LIMITS.maxSummaryLength
    ? text
    : text.slice(0, EVIDENCE_LIMITS.maxSummaryLength);
}

export function convertStrykerReportToEvidence(
  report: unknown,
  tests: readonly StrykerMappableTest[],
): EvidenceEnvelope {
  if (!isPlainObject(report)) {
    throw new EvidenceError('Stryker report must be a JSON object.');
  }
  if (!isPlainObject(report.files)) {
    throw new EvidenceError('Stryker report must include a "files" object.');
  }
  const version =
    typeof report.schemaVersion === 'string' && report.schemaVersion.trim()
      ? report.schemaVersion
          .trim()
          .slice(0, EVIDENCE_LIMITS.maxProducerFieldLength)
      : '1';
  const testIdByStrykerId = buildStrykerTestIdMap(report.testFiles, tests);
  const records: EvidenceRecord[] = [];
  const seenIds = new Set<string>();

  for (const [rawSourcePath, fileEntry] of Object.entries(report.files)) {
    if (!isPlainObject(fileEntry) || !Array.isArray(fileEntry.mutants)) {
      throw new EvidenceError(
        `Stryker report file "${rawSourcePath}" must contain a "mutants" array.`,
      );
    }
    const sourcePath = normalizePosixPath(rawSourcePath);
    for (const mutant of fileEntry.mutants) {
      if (!isPlainObject(mutant)) {
        throw new EvidenceError(
          `Stryker mutant in "${sourcePath}" must be an object.`,
        );
      }
      const mutantId = typeof mutant.id === 'string' ? mutant.id : '';
      const status = typeof mutant.status === 'string' ? mutant.status : '';
      const mutatorName =
        typeof mutant.mutatorName === 'string' && mutant.mutatorName
          ? mutant.mutatorName
          : 'unknown';
      const killedBy = Array.isArray(mutant.killedBy)
        ? mutant.killedBy.filter((id): id is string => typeof id === 'string')
        : [];
      const coveredBy = Array.isArray(mutant.coveredBy)
        ? mutant.coveredBy.filter((id): id is string => typeof id === 'string')
        : [];
      const linkedStrykerIds = new Set([...killedBy, ...coveredBy]);
      const sourceLines = parseSourceLines(mutant.location);

      for (const strykerTestId of linkedStrykerIds) {
        const testId = testIdByStrykerId.get(strykerTestId);
        if (!testId) {
          continue;
        }
        const mapped = mapMutantStatus(
          status,
          killedBy.includes(strykerTestId),
        );
        if (!mapped) {
          continue;
        }
        const id = makeRecordId(sourcePath, mutantId, testId);
        if (seenIds.has(id)) {
          continue;
        }
        seenIds.add(id);
        records.push({
          id,
          kind: mapped.kind,
          subject: { testId },
          summary: makeSummary(status, mutatorName, sourcePath, sourceLines),
          confidence: { level: mapped.confidence },
          provenance: {
            sourcePath,
            ...(sourceLines ? { sourceLines } : {}),
          },
        });
      }
    }
  }

  return parseEvidenceEnvelope({
    version: '1',
    producer: { kind: 'mutation', name: 'stryker-adapter', version },
    records,
  });
}

async function loadBoundedJson(
  filePath: string,
  label: string,
): Promise<unknown> {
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
      if (bytesRead === 0) {
        break;
      }
      totalBytes += bytesRead;
      if (totalBytes > EVIDENCE_LIMITS.maxFileBytes) {
        throw new EvidenceError(
          `${label} "${filePath}" exceeds max size of ${EVIDENCE_LIMITS.maxFileBytes} bytes.`,
        );
      }
      chunks.push(Buffer.from(buffer.subarray(0, bytesRead)));
    }
    const raw = Buffer.concat(chunks, totalBytes).toString('utf8');
    try {
      return JSON.parse(raw) as unknown;
    } catch (error) {
      throw new EvidenceError(
        `Invalid JSON in ${label} "${filePath}": ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  } finally {
    await handle.close();
  }
}

export async function loadStrykerEvidence(
  strykerReportPath: string,
  reviewJsonPath: string,
): Promise<EvidenceEnvelope> {
  const [strykerRaw, reviewRaw] = await Promise.all([
    loadBoundedJson(strykerReportPath, 'Stryker report'),
    loadBoundedJson(reviewJsonPath, 'v2 review JSON'),
  ]);
  if (
    !isPlainObject(reviewRaw) ||
    reviewRaw.schemaVersion !== '2' ||
    !Array.isArray(reviewRaw.tests)
  ) {
    throw new EvidenceError(
      'Review input must be a schemaVersion "2" audit result with a "tests" array.',
    );
  }
  return convertStrykerReportToEvidence(
    strykerRaw,
    reviewRaw.tests as StrykerMappableTest[],
  );
}
