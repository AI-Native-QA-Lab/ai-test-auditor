import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { open } from 'node:fs/promises';
import {
  EVIDENCE_LIMITS,
  EvidenceError,
  parseEvidenceEnvelope,
  type EvidenceEnvelope,
  type EvidenceRecord,
} from './evidence.js';

export interface RuntimeMappableTest {
  readonly name: string;
  readonly line: number;
  readonly testId?: string;
  readonly relativeFilePath?: string;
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

function matchesFilePath(reportPath: string, relativePath: string): boolean {
  const normReport = normalizePosixPath(reportPath);
  const normRel = normalizePosixPath(relativePath);
  return normReport === normRel || normReport.endsWith(`/${normRel}`);
}

function mapStatus(status: string): string | undefined {
  if (status === 'passed') return 'runtime.test_passed';
  if (status === 'failed') return 'runtime.test_failed';
  if (status === 'skipped' || status === 'pending' || status === 'todo') {
    return 'runtime.test_skipped';
  }
  return undefined;
}

function makeRecordId(
  relativeFilePath: string,
  testId: string,
  index: number,
): string {
  const raw = `runtime:${relativeFilePath}:${index}:${testId.slice(0, 12)}`;
  if (raw.length <= EVIDENCE_LIMITS.maxIdLength) {
    return raw;
  }
  const digest = createHash('sha256').update(raw).digest('hex').slice(0, 32);
  return `runtime:${digest}:${testId.slice(0, 12)}`;
}

export function convertRuntimeReportToEvidence(
  report: unknown,
  tests: readonly RuntimeMappableTest[],
): EvidenceEnvelope {
  if (!isPlainObject(report)) {
    throw new EvidenceError('Runtime report must be a JSON object.');
  }
  if (!Array.isArray(report.testResults)) {
    throw new EvidenceError(
      'Runtime report must include a "testResults" array.',
    );
  }
  const v2Tests = tests.filter(
    (
      test,
    ): test is RuntimeMappableTest & {
      testId: string;
      relativeFilePath: string;
    } =>
      typeof test.testId === 'string' &&
      test.testId.length > 0 &&
      typeof test.relativeFilePath === 'string',
  );

  const records: EvidenceRecord[] = [];
  const seenIds = new Set<string>();

  for (const fileResult of report.testResults) {
    if (
      !isPlainObject(fileResult) ||
      typeof fileResult.name !== 'string' ||
      !Array.isArray(fileResult.assertionResults)
    ) {
      throw new EvidenceError(
        'Each runtime testResults entry must have string "name" and array "assertionResults".',
      );
    }
    const sameFile = v2Tests.filter((test) =>
      matchesFilePath(fileResult.name as string, test.relativeFilePath),
    );
    if (sameFile.length === 0) {
      continue;
    }

    for (let i = 0; i < fileResult.assertionResults.length; i += 1) {
      const entry = fileResult.assertionResults[i];
      if (!isPlainObject(entry) || typeof entry.status !== 'string') {
        continue;
      }
      const kind = mapStatus(entry.status);
      if (!kind) {
        continue;
      }
      const line = isPlainObject(entry.location)
        ? positiveInt(entry.location.line)
        : undefined;
      let matches =
        line !== undefined ? sameFile.filter((test) => test.line === line) : [];
      if (matches.length === 0 && typeof entry.title === 'string') {
        matches = sameFile.filter((test) => test.name === entry.title);
      }
      if (matches.length !== 1) {
        continue;
      }
      const target = matches[0];
      const sourcePath = normalizePosixPath(target.relativeFilePath);
      const id = makeRecordId(sourcePath, target.testId, i);
      if (seenIds.has(id)) {
        continue;
      }
      seenIds.add(id);
      const title =
        typeof entry.title === 'string' && entry.title
          ? entry.title
          : target.name;
      const summary = `Runtime test ${entry.status}: ${title}`.slice(
        0,
        EVIDENCE_LIMITS.maxSummaryLength,
      );
      records.push({
        id,
        kind,
        subject: { testId: target.testId },
        summary,
        confidence: { level: 'high' },
        provenance: {
          sourcePath,
          ...(line !== undefined
            ? { sourceLines: { start: line, end: line } }
            : {}),
        },
      });
    }
  }

  return parseEvidenceEnvelope({
    version: '1',
    producer: { kind: 'runtime', name: 'vitest-jest-adapter', version: '1' },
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
      if (bytesRead === 0) break;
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

export async function loadRuntimeEvidence(
  reportPath: string,
  reviewJsonPath: string,
): Promise<EvidenceEnvelope> {
  const [reportRaw, reviewRaw] = await Promise.all([
    loadBoundedJson(reportPath, 'runtime report'),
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
  return convertRuntimeReportToEvidence(
    reportRaw,
    reviewRaw.tests as RuntimeMappableTest[],
  );
}
