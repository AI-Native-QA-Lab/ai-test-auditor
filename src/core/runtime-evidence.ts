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
  type EvidenceEnvelope,
  type EvidenceRecord,
  type MappableV2Test,
} from './evidence.js';

export type RuntimeMappableTest = MappableV2Test;

interface NormalizedRuntimeEntry {
  readonly filePath: string;
  readonly title: string;
  readonly line?: number;
  readonly status: 'passed' | 'failed' | 'skipped';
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
          const lastResult =
            Array.isArray(testItem.results) && testItem.results.length > 0
              ? testItem.results[testItem.results.length - 1]
              : undefined;
          const rawStatus =
            typeof testItem.status === 'string'
              ? testItem.status
              : isPlainObject(lastResult) &&
                  typeof lastResult.status === 'string'
                ? lastResult.status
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
  const cleaned = xml.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '');
  if (!/<test(?:suites|suite|case)\b/.test(cleaned)) {
    throw new EvidenceError(
      'JUnit XML report must contain <testsuites>, <testsuite>, or <testcase> elements.',
    );
  }
  const entries: NormalizedRuntimeEntry[] = [];
  const tokenPattern =
    /<testsuite\b([^>]*)>|<\/testsuite>|<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g;
  const suiteFiles: string[] = [];

  for (const match of cleaned.matchAll(tokenPattern)) {
    const token = match[0];
    if (token.startsWith('<testsuite')) {
      const attrs = parseXmlAttributes(match[1] ?? '');
      const inherited = suiteFiles[suiteFiles.length - 1] ?? '';
      suiteFiles.push(attrs.file || inherited);
      continue;
    }
    if (token === '</testsuite>') {
      suiteFiles.pop();
      continue;
    }
    const attrs = parseXmlAttributes(match[2] ?? '');
    const body = match[3] ?? '';
    const inheritedFile = suiteFiles[suiteFiles.length - 1] ?? '';
    const filePath = attrs.file || inheritedFile || attrs.classname || '';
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
          matchesRelativeFilePath(entry.filePath, test.relativeFilePath),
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

export async function loadRuntimeEvidence(
  reportPath: string,
  reviewJsonPath: string,
): Promise<EvidenceEnvelope> {
  const [reportText, tests] = await Promise.all([
    loadBoundedTextFile(reportPath, 'runtime report'),
    loadV2ReviewTests(reviewJsonPath),
  ]);

  if (reportText.trimStart().startsWith('<')) {
    return convertRuntimeReportToEvidence(reportText, tests);
  }

  let reportRaw: unknown;
  try {
    reportRaw = JSON.parse(reportText) as unknown;
  } catch (error) {
    throw new EvidenceError(
      `Invalid JSON in runtime report "${reportPath}": ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  return convertRuntimeReportToEvidence(reportRaw, tests);
}
