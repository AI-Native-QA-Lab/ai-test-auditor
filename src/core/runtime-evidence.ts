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

interface NormalizedRuntimeEntry {
  readonly filePath: string;
  readonly title: string;
  readonly line?: number;
  readonly status: 'passed' | 'failed' | 'skipped';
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

function mapVitestStatus(
  status: string,
): 'passed' | 'failed' | 'skipped' | undefined {
  if (status === 'passed') return 'passed';
  if (status === 'failed') return 'failed';
  if (status === 'skipped' || status === 'pending' || status === 'todo') {
    return 'skipped';
  }
  return undefined;
}

function mapPlaywrightStatus(
  status: string,
): 'passed' | 'failed' | 'skipped' | undefined {
  if (status === 'expected' || status === 'passed') return 'passed';
  if (
    status === 'unexpected' ||
    status === 'failed' ||
    status === 'timedOut' ||
    status === 'interrupted'
  ) {
    return 'failed';
  }
  if (status === 'skipped') return 'skipped';
  return undefined;
}

function extractVitestEntries(
  testResults: readonly unknown[],
): NormalizedRuntimeEntry[] {
  const entries: NormalizedRuntimeEntry[] = [];
  for (const fileResult of testResults) {
    if (
      !isPlainObject(fileResult) ||
      typeof fileResult.name !== 'string' ||
      !Array.isArray(fileResult.assertionResults)
    ) {
      throw new EvidenceError(
        'Each runtime testResults entry must have string "name" and array "assertionResults".',
      );
    }
    for (const entry of fileResult.assertionResults) {
      if (!isPlainObject(entry) || typeof entry.status !== 'string') continue;
      const status = mapVitestStatus(entry.status);
      if (!status) continue;
      const line = isPlainObject(entry.location)
        ? positiveInt(entry.location.line)
        : undefined;
      entries.push({
        filePath: fileResult.name,
        title: typeof entry.title === 'string' ? entry.title : '',
        ...(line !== undefined ? { line } : {}),
        status,
      });
    }
  }
  return entries;
}

function extractPlaywrightEntries(
  suites: readonly unknown[],
  inheritedFile = '',
): NormalizedRuntimeEntry[] {
  const entries: NormalizedRuntimeEntry[] = [];
  for (const suite of suites) {
    if (!isPlainObject(suite)) continue;
    const suiteFile =
      typeof suite.file === 'string' && suite.file ? suite.file : inheritedFile;
    if (Array.isArray(suite.specs)) {
      for (const spec of suite.specs) {
        if (!isPlainObject(spec)) continue;
        const specFile =
          typeof spec.file === 'string' && spec.file ? spec.file : suiteFile;
        const line = positiveInt(spec.line);
        const title = typeof spec.title === 'string' ? spec.title : '';
        const specTests = Array.isArray(spec.tests) ? spec.tests : [];
        for (const testItem of specTests) {
          if (!isPlainObject(testItem)) continue;
          const rawStatus =
            typeof testItem.status === 'string'
              ? testItem.status
              : Array.isArray(testItem.results) &&
                  testItem.results.length > 0 &&
                  isPlainObject(
                    testItem.results[testItem.results.length - 1],
                  ) &&
                  typeof (
                    testItem.results[testItem.results.length - 1] as Record<
                      string,
                      unknown
                    >
                  ).status === 'string'
                ? ((
                    testItem.results[testItem.results.length - 1] as Record<
                      string,
                      unknown
                    >
                  ).status as string)
                : '';
          const status = mapPlaywrightStatus(rawStatus);
          if (!status || !specFile) continue;
          entries.push({
            filePath: specFile,
            title,
            ...(line !== undefined ? { line } : {}),
            status,
          });
        }
      }
    }
    if (Array.isArray(suite.suites)) {
      entries.push(...extractPlaywrightEntries(suite.suites, suiteFile));
    }
  }
  return entries;
}

function parseXmlAttributes(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrPattern = /([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  for (const match of raw.matchAll(attrPattern)) {
    const key = match[1];
    const value = (match[2] ?? match[3] ?? '')
      .replaceAll('&quot;', '"')
      .replaceAll('&apos;', "'")
      .replaceAll('&lt;', '<')
      .replaceAll('&gt;', '>')
      .replaceAll('&amp;', '&');
    attrs[key] = value;
  }
  return attrs;
}

function extractJunitEntries(xml: string): NormalizedRuntimeEntry[] {
  if (!/<test(?:suites|suite|case)\b/.test(xml)) {
    throw new EvidenceError(
      'JUnit XML report must contain <testsuites>, <testsuite>, or <testcase> elements.',
    );
  }
  const entries: NormalizedRuntimeEntry[] = [];
  const testcasePattern = /<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g;
  for (const match of xml.matchAll(testcasePattern)) {
    const attrs = parseXmlAttributes(match[1] ?? '');
    const body = match[2] ?? '';
    const filePath = attrs.file || attrs.classname || '';
    const title = attrs.name || '';
    const parsedLine = attrs.line ? Number.parseInt(attrs.line, 10) : undefined;
    const line = positiveInt(parsedLine);
    const status: 'passed' | 'failed' | 'skipped' = /<(?:failure|error)\b/.test(
      body,
    )
      ? 'failed'
      : /<skipped\b/.test(body)
        ? 'skipped'
        : 'passed';
    if (!filePath && !title) continue;
    entries.push({
      filePath,
      title,
      ...(line !== undefined ? { line } : {}),
      status,
    });
  }
  return entries;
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

function buildRuntimeEnvelope(
  adapterName: string,
  entries: readonly NormalizedRuntimeEntry[],
  tests: readonly RuntimeMappableTest[],
): EvidenceEnvelope {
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

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    const sameFile = entry.filePath
      ? v2Tests.filter((test) =>
          matchesFilePath(entry.filePath, test.relativeFilePath),
        )
      : [];
    if (sameFile.length === 0) continue;

    let matches =
      entry.line !== undefined
        ? sameFile.filter((test) => test.line === entry.line)
        : [];
    if (matches.length === 0 && entry.title) {
      matches = sameFile.filter((test) => test.name === entry.title);
    }
    if (matches.length !== 1) continue;

    const target = matches[0];
    const sourcePath = normalizePosixPath(target.relativeFilePath);
    const id = makeRecordId(sourcePath, target.testId, i);
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    const title = entry.title || target.name;
    const summary = `Runtime test ${entry.status}: ${title}`.slice(
      0,
      EVIDENCE_LIMITS.maxSummaryLength,
    );
    records.push({
      id,
      kind: `runtime.test_${entry.status}`,
      subject: { testId: target.testId },
      summary,
      confidence: { level: 'high' },
      provenance: {
        sourcePath,
        ...(entry.line !== undefined
          ? { sourceLines: { start: entry.line, end: entry.line } }
          : {}),
      },
    });
  }

  return parseEvidenceEnvelope({
    version: '1',
    producer: { kind: 'runtime', name: adapterName, version: '1' },
    records,
  });
}

export function convertRuntimeReportToEvidence(
  report: unknown,
  tests: readonly RuntimeMappableTest[],
): EvidenceEnvelope {
  if (typeof report === 'string') {
    return buildRuntimeEnvelope(
      'junit-xml-adapter',
      extractJunitEntries(report),
      tests,
    );
  }
  if (!isPlainObject(report)) {
    throw new EvidenceError(
      'Runtime report must be a JSON object or JUnit XML.',
    );
  }
  if (Array.isArray(report.testResults)) {
    return buildRuntimeEnvelope(
      'vitest-jest-adapter',
      extractVitestEntries(report.testResults),
      tests,
    );
  }
  if (Array.isArray(report.suites)) {
    return buildRuntimeEnvelope(
      'playwright-adapter',
      extractPlaywrightEntries(report.suites),
      tests,
    );
  }
  throw new EvidenceError(
    'Runtime report must include "testResults" (Vitest/Jest) or "suites" (Playwright).',
  );
}

async function loadBoundedText(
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

export async function loadRuntimeEvidence(
  reportPath: string,
  reviewJsonPath: string,
): Promise<EvidenceEnvelope> {
  const [reportText, reviewText] = await Promise.all([
    loadBoundedText(reportPath, 'runtime report'),
    loadBoundedText(reviewJsonPath, 'v2 review JSON'),
  ]);

  let reviewRaw: unknown;
  try {
    reviewRaw = JSON.parse(reviewText) as unknown;
  } catch (error) {
    throw new EvidenceError(
      `Invalid JSON in v2 review JSON "${reviewJsonPath}": ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (
    !isPlainObject(reviewRaw) ||
    reviewRaw.schemaVersion !== '2' ||
    !Array.isArray(reviewRaw.tests)
  ) {
    throw new EvidenceError(
      'Review input must be a schemaVersion "2" audit result with a "tests" array.',
    );
  }

  const trimmed = reportText.trimStart();
  if (trimmed.startsWith('<')) {
    return convertRuntimeReportToEvidence(
      reportText,
      reviewRaw.tests as RuntimeMappableTest[],
    );
  }

  let reportRaw: unknown;
  try {
    reportRaw = JSON.parse(reportText) as unknown;
  } catch (error) {
    throw new EvidenceError(
      `Invalid JSON in runtime report "${reportPath}": ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  return convertRuntimeReportToEvidence(
    reportRaw,
    reviewRaw.tests as RuntimeMappableTest[],
  );
}
