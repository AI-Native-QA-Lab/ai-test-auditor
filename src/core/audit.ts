import { realpath, stat } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { extractTestsWithDiagnostics } from './extractor.js';
import { AuditConfigError, loadAuditConfig } from './config.js';
import { evaluateRules } from './rule-engine.js';
import { scanFiles } from './scanner.js';
import {
  classifyTest,
  countClassifications,
  summarizeAudit,
} from './summary.js';
import { isSupportedTestFile } from './test-files.js';
import { selectChangedFiles } from './changed-files.js';
import { evaluatePolicy, loadPolicy } from './policy.js';
import { compareBaseline, loadBaseline } from './baseline.js';
import {
  findingAssociationKey,
  identityPath,
  testIdentity,
} from './test-identity.js';
import type {
  AuditResult,
  AuditTestCase,
  Finding,
  ParserDiagnostic,
  TestCase,
  TestType,
} from './types.js';

export type ReviewType = Exclude<TestType, 'unknown'> | 'auto';
export interface AuditOptions {
  readonly type?: ReviewType;
  readonly configPath?: string;
  readonly changedSince?: string;
  readonly policyPath?: string;
  readonly baselinePath?: string;
  readonly schemaVersion?: '1' | '2';
  readonly identityRoot?: string;
  readonly onSource?: (filePath: string, source: string) => void;
}

export class InputPathError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InputPathError';
  }
}

export function auditTestCases(tests: readonly TestCase[]): AuditResult {
  const findingsByTest = tests.map((testCase) => {
    const findings = evaluateRules(testCase);
    if (!testCase.analysisContext?.identity) return findings;
    const unique = new Map<string, Finding>();
    for (const finding of findings) {
      const key = findingAssociationKey(finding);
      if (!unique.has(key)) unique.set(key, finding);
    }
    return [...unique.values()].sort(
      (a, b) =>
        (a.evidenceOffset ?? 0) - (b.evidenceOffset ?? 0) ||
        a.ruleId.localeCompare(b.ruleId, 'en'),
    );
  });
  const findings = findingsByTest.flat();
  const classifications = findingsByTest.map(classifyTest);

  return {
    tests: tests.map(publicAuditTestCase),
    findings,
    summary: summarizeAudit(countClassifications(classifications), findings),
  };
}

function publicAuditTestCase(testCase: TestCase): AuditTestCase {
  const {
    expectBindings: _expectBindings,
    analysisContext: _analysisContext,
    ...publicTestCase
  } = testCase;
  void _expectBindings;
  void _analysisContext;
  return _analysisContext?.identity
    ? { ...publicTestCase, ..._analysisContext.identity }
    : publicTestCase;
}

export async function auditPath(
  inputPath: string,
  options: AuditOptions | ReviewType = 'auto',
): Promise<AuditResult> {
  return auditPathWithMode(inputPath, options, false);
}

export async function auditBenchmarkFixture(
  inputPath: string,
  type: ReviewType,
  identityRoot?: string,
): Promise<AuditResult> {
  return auditPathWithMode(
    inputPath,
    identityRoot ? { type, schemaVersion: '2', identityRoot } : type,
    true,
  );
}

async function auditPathWithMode(
  inputPath: string,
  options: AuditOptions | ReviewType,
  benchmarkFixture: boolean,
): Promise<AuditResult> {
  const reviewType =
    typeof options === 'string' ? options : (options.type ?? 'auto');
  const absolutePath = resolve(inputPath);
  const identityRoot =
    typeof options === 'string'
      ? undefined
      : await resolveIdentityRoot(options, absolutePath);
  let inputStats;

  try {
    inputStats = await stat(absolutePath);
  } catch (error) {
    if (!isFileSystemError(error)) throw error;
    throw new InputPathError(
      error.code === 'ENOENT'
        ? `Input path does not exist: ${absolutePath}`
        : `Input path cannot be read: ${absolutePath}`,
    );
  }

  let files: string[];
  if (inputStats.isDirectory()) {
    try {
      files = await scanFiles(absolutePath);
    } catch (error) {
      if (!isFileSystemError(error)) throw error;
      throw new InputPathError(`Input path cannot be read: ${absolutePath}`);
    }
  } else if (
    inputStats.isFile() &&
    (isSupportedTestFile(absolutePath) ||
      (benchmarkFixture && absolutePath.endsWith('.fixture.ts')))
  ) {
    files = [absolutePath];
  } else if (inputStats.isFile()) {
    throw new InputPathError(
      `Input file is not a supported test file: ${absolutePath}`,
    );
  } else {
    throw new InputPathError(
      `Input path must be a file or directory: ${absolutePath}`,
    );
  }

  const config =
    typeof options === 'string'
      ? { include: [], exclude: [] }
      : await readConfig(options.configPath);
  const changedSince =
    typeof options === 'string' ? undefined : options.changedSince;
  const selection = changedSince
    ? await selectChangedFiles(
        inputStats.isDirectory() ? absolutePath : resolve(absolutePath, '..'),
        changedSince,
      )
    : undefined;
  const changedFiles = selection ? new Set(selection.files) : undefined;
  const candidateFiles = changedFiles
    ? files.filter((file) => changedFiles.has(file))
    : files;
  const selectedFiles = candidateFiles.filter((filePath) => {
    const name = basename(filePath);
    return (
      (config.include.length === 0 || config.include.includes(name)) &&
      !config.exclude.includes(name)
    );
  });
  const processingFiles = identityRoot
    ? await Promise.all(
        selectedFiles.map(async (filePath) => {
          const canonical = await identityRealPath(filePath);
          const relativeFilePath = identityPath(identityRoot, canonical);
          if (!relativeFilePath) {
            throw new InputPathError(
              `Source is outside identity root: ${filePath}`,
            );
          }
          return { filePath: canonical, relativeFilePath };
        }),
      )
    : selectedFiles.map((filePath) => ({
        filePath,
        relativeFilePath: undefined,
      }));
  if (identityRoot) {
    processingFiles.sort((a, b) =>
      (a.relativeFilePath ?? '') < (b.relativeFilePath ?? '')
        ? -1
        : (a.relativeFilePath ?? '') > (b.relativeFilePath ?? '')
          ? 1
          : 0,
    );
  }
  const publicTests: AuditTestCase[] = [];
  const findings: Finding[] = [];
  const diagnostics: ParserDiagnostic[] = [];
  const counts = { fake: 0, weak: 0, invalid: 0, unassessed: 0 };
  let candidateRegistrations = 0;
  let parseAttempts = 0;
  const seenTestIds = new Set<string>();
  for (const { filePath, relativeFilePath } of processingFiles) {
    let outcome;
    try {
      outcome = extractTestsWithDiagnostics(
        filePath,
        typeof options === 'string' ? undefined : options.onSource,
      );
    } catch (error) {
      if (!isFileSystemError(error)) throw error;
      throw new InputPathError(
        `Test file cannot be read: ${filePath} (${error.code})`,
      );
    }
    parseAttempts++;
    candidateRegistrations += outcome.candidateRegistrations;
    const fileTests = outcome.tests.map((testCase) => {
      const reviewed = applyReviewType(testCase, reviewType);
      if (!relativeFilePath) return reviewed;
      const context = reviewed.analysisContext;
      if (!context || context.registrationStart === undefined) {
        throw new Error('Test registration identity is unavailable.');
      }
      const identity = testIdentity(
        relativeFilePath,
        context.registrationStart,
        context.callbackStart,
      );
      if (seenTestIds.has(identity.testId)) {
        throw new InputPathError(
          `Duplicate test identity: ${relativeFilePath}`,
        );
      }
      seenTestIds.add(identity.testId);
      return { ...reviewed, analysisContext: { ...context, identity } };
    });
    if (identityRoot) {
      fileTests.sort(
        (a, b) =>
          (a.analysisContext?.registrationStart ?? 0) -
          (b.analysisContext?.registrationStart ?? 0),
      );
    }
    const fileResult = auditTestCases(fileTests);
    publicTests.push(...fileResult.tests);
    findings.push(...fileResult.findings);
    diagnostics.push(...outcome.diagnostics);
    for (const key of ['fake', 'weak', 'invalid', 'unassessed'] as const) {
      counts[key] += fileResult.summary[key];
    }
  }
  const result: AuditResult = {
    ...(identityRoot ? { schemaVersion: '2' as const } : {}),
    tests: publicTests,
    findings,
    summary: summarizeAudit(counts, findings),
    scope: {
      version: '1',
      discoveredFiles: files.length,
      selectedFiles: selectedFiles.length,
      filteredFiles: files.length - selectedFiles.length,
      parseAttempts,
      candidateRegistrations,
      extractedCallbacks: publicTests.length,
      unsupportedRegistrations: candidateRegistrations - publicTests.length,
      parserDiagnostics: diagnostics.length,
    },
  };
  const withDiagnostics =
    diagnostics.length === 0
      ? result
      : appendParserDiagnostics(result, diagnostics);
  const auditedResult = selection
    ? {
        ...withDiagnostics,
        selection: { ...selection, files: selectedFiles.sort() },
      }
    : withDiagnostics;
  const baselinePath =
    typeof options === 'string' ? undefined : options.baselinePath;
  const baselineRoot =
    baselinePath && identityRoot
      ? inputStats.isDirectory()
        ? await identityRealPath(absolutePath)
        : dirname(await identityRealPath(absolutePath))
      : inputStats.isDirectory()
        ? absolutePath
        : dirname(absolutePath);
  const withBaseline = baselinePath
    ? {
        ...auditedResult,
        baseline: compareBaseline(
          await loadBaseline(baselinePath),
          auditedResult.findings,
          baselineRoot,
        ),
      }
    : auditedResult;
  const policyPath =
    typeof options === 'string' ? undefined : options.policyPath;
  if (!policyPath) return withBaseline;

  return {
    ...withBaseline,
    policy: evaluatePolicy(await loadPolicy(policyPath), withBaseline.findings),
  };
}

async function identityRealPath(path: string): Promise<string> {
  try {
    return await realpath(path);
  } catch (error) {
    if (!isFileSystemError(error)) throw error;
    throw new InputPathError(`Identity path cannot be resolved: ${path}`);
  }
}

async function resolveIdentityRoot(
  options: AuditOptions,
  inputPath: string,
): Promise<string | undefined> {
  if (options.schemaVersion !== '2') {
    if (options.identityRoot !== undefined) {
      throw new InputPathError('Identity root requires schema version 2.');
    }
    return undefined;
  }
  if (!options.identityRoot) {
    throw new InputPathError('Schema version 2 requires an identity root.');
  }
  const root = await identityRealPath(resolve(options.identityRoot));
  let rootStat;
  try {
    rootStat = await stat(root);
  } catch (error) {
    if (!isFileSystemError(error)) throw error;
    throw new InputPathError(`Identity root cannot be read: ${root}`);
  }
  if (!rootStat.isDirectory()) {
    throw new InputPathError(`Identity root must be a directory: ${root}`);
  }
  const input = await identityRealPath(inputPath);
  if (input !== root && !identityPath(root, input)) {
    throw new InputPathError(`Input is outside identity root: ${inputPath}`);
  }
  return root;
}

export function isFileSystemError(
  error: unknown,
): error is Error & { readonly code: string } {
  return (
    error instanceof Error &&
    'code' in error &&
    typeof error.code === 'string' &&
    ('syscall' in error || error.code === 'ERR_INVALID_ARG_VALUE')
  );
}

function appendParserDiagnostics(
  result: AuditResult,
  diagnostics: readonly ParserDiagnostic[],
): AuditResult {
  const parserFindings: Finding[] = diagnostics.map((diagnostic) => ({
    ruleId: 'PARSER001',
    classification: 'INVALID',
    severity: 'WARNING',
    confidence: 'HIGH',
    filePath: diagnostic.filePath,
    line: diagnostic.line,
    message: `PARSER001 could not reliably parse this source: ${diagnostic.message}`,
    remediation:
      'Fix the reported source syntax before relying on this audit result.',
  }));
  const findings = [...result.findings, ...parserFindings];
  return {
    ...result,
    findings,
    diagnostics,
    summary: summarizeAudit(
      {
        ...result.summary,
        invalid: result.summary.invalid + parserFindings.length,
      },
      findings,
    ),
  };
}

async function readConfig(configPath?: string): Promise<{
  readonly include: readonly string[];
  readonly exclude: readonly string[];
}> {
  if (!configPath) return { include: [], exclude: [] };
  try {
    const config = await loadAuditConfig(resolve(configPath));
    return config;
  } catch (error) {
    if (!(error instanceof AuditConfigError)) throw error;
    throw new InputPathError(`Config file is invalid: ${resolve(configPath)}`);
  }
}

function applyReviewType(testCase: TestCase, reviewType: ReviewType): TestCase {
  if (reviewType === 'auto') return testCase;
  return { ...testCase, type: reviewType };
}
