import { createHash } from 'node:crypto';
import {
  EVIDENCE_LIMITS,
  EvidenceError,
  isPlainObject,
  loadBoundedTextFile,
  loadV2ReviewTests,
  matchesRelativeFilePath,
  normalizePosixPath,
  parseEvidenceEnvelope,
  positiveInt,
  type EvidenceConfidenceLevel,
  type EvidenceEnvelope,
  type EvidenceRecord,
  type MappableV2Test,
} from './evidence.js';

export type StrykerMappableTest = MappableV2Test;

interface StrykerLocation {
  readonly start?: { readonly line?: unknown };
  readonly end?: { readonly line?: unknown };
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
    const sameFile = v2Tests.filter((test) =>
      matchesRelativeFilePath(rawPath, test.relativeFilePath),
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

export async function loadStrykerEvidence(
  strykerReportPath: string,
  reviewJsonPath: string,
): Promise<EvidenceEnvelope> {
  const [strykerText, tests] = await Promise.all([
    loadBoundedTextFile(strykerReportPath, 'Stryker report'),
    loadV2ReviewTests(reviewJsonPath),
  ]);
  let strykerRaw: unknown;
  try {
    strykerRaw = JSON.parse(strykerText) as unknown;
  } catch (error) {
    throw new EvidenceError(
      `Invalid JSON in Stryker report "${strykerReportPath}": ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  return convertStrykerReportToEvidence(strykerRaw, tests);
}
