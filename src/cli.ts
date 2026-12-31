#!/usr/bin/env node

import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { open, rename, rm, stat } from 'node:fs/promises';
import { dirname, basename, join, resolve } from 'node:path';
import { Command, CommanderError, Option } from 'commander';
import {
  auditPath,
  InputPathError,
  isFileSystemError,
  type ReviewType,
} from './core/audit.js';
import { scanFiles } from './core/scanner.js';
import { ChangedFilesError } from './core/changed-files.js';
import {
  renderHtml,
  renderJson,
  renderText,
  type ReportLocale,
} from './reporters.js';
import { SemanticReportError, loadSemanticReport } from './core/semantic.js';
import { MutationReportError, loadMutationReport } from './core/mutation.js';
import {
  EvidenceError,
  loadEvidenceEnvelope,
  validateEvidenceSubjects,
  type EvidenceEnvelope,
} from './core/evidence.js';
import { loadStrykerEvidence } from './core/stryker-evidence.js';
import { loadRuntimeEvidence } from './core/runtime-evidence.js';
import { PolicyError } from './core/policy.js';
import { BaselineError } from './core/baseline.js';
import {
  createAdvisoryDecision,
  DecisionError,
  loadDecisionEnvelope,
} from './core/decision.js';
import { GateError, createGateResult } from './core/gate.js';
import { GatePolicyError, loadGatePolicy } from './core/gate-policy.js';
import {
  BenchmarkError,
  renderBenchmarkText,
  runBenchmark,
} from './core/benchmark.js';

export interface CliIo {
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
}

const defaultIo: CliIo = {
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
};

type OutputFormat = 'text' | 'json' | 'html';

export function defaultReportOutputPath(
  format: OutputFormat,
  locale: ReportLocale,
  cwd: string = process.cwd(),
): string | undefined {
  if (format !== 'html') return undefined;
  return join(cwd, locale === 'zh-CN' ? 'audit-zh.html' : 'audit.html');
}

export async function runCli(
  args: readonly string[],
  io: CliIo = defaultIo,
): Promise<number> {
  let program: Command;
  try {
    program = createProgram(io);
  } catch (error) {
    if (error instanceof InputPathError) {
      io.stderr(`Error: ${error.message}\n`);
      return 2;
    }
    throw error;
  }
  let resultCode = 0;

  program
    .command('review')
    .description(
      'Audit JavaScript and TypeScript test source without executing it',
    )
    .argument('[path]', 'test file or directory to review', '.')
    .addOption(
      new Option('--type <type>', 'test type')
        .choices(['unit', 'api', 'e2e', 'auto'])
        .default('auto'),
    )
    .option(
      '--config <path>',
      'JSON configuration file with include and exclude arrays',
    )
    .option(
      '--changed-since <ref>',
      'review supported test files changed since a local commit',
    )
    .option(
      '--semantic-report <path>',
      'versioned offline semantic-report JSON',
    )
    .option(
      '--mutation-report <path>',
      'versioned offline mutation-evidence JSON',
    )
    .option(
      '--evidence <path>',
      'versioned offline external-evidence envelope JSON (repeatable)',
      (value: string, previous: string[]) => [...previous, value],
      [] as string[],
    )
    .option('--policy <path>', 'versioned advisory policy JSON')
    .option('--baseline <path>', 'versioned advisory finding-baseline JSON')
    .addOption(
      new Option('--format <format>', 'output format')
        .choices(['text', 'json', 'html'])
        .default('text'),
    )
    .addOption(
      new Option('--schema-version <version>', 'review identity schema version')
        .choices(['1', '2'])
        .default('1'),
    )
    .option(
      '--identity-root <dir>',
      'required source root for schema version 2',
    )
    .option('--locale <locale>', 'human-readable report locale', 'en')
    .option('--output <path>', 'write the report to a file')
    .option(
      '--print-output-path',
      'print the absolute report path after writing the report',
    )
    .addHelpText(
      'after',
      '\nExit codes:\n  0  No FAKE findings\n  1  One or more FAKE findings\n  2  Invalid command or input\n',
    )
    .action(
      async (
        inputPath: string,
        options: {
          readonly type: ReviewType;
          readonly format: OutputFormat;
          readonly schemaVersion: '1' | '2';
          readonly identityRoot?: string;
          readonly locale: string;
          readonly output?: string;
          readonly printOutputPath?: boolean;
          readonly config?: string;
          readonly changedSince?: string;
          readonly semanticReport?: string;
          readonly mutationReport?: string;
          readonly evidence: readonly string[];
          readonly policy?: string;
          readonly baseline?: string;
        },
      ) => {
        const locale = parseReportLocale(options.locale);
        const hasEvidence = options.evidence.length > 0;
        if (hasEvidence && options.schemaVersion !== '2') {
          throw new EvidenceError('Evidence requires --schema-version 2.');
        }
        const sources = new Map<string, string>();
        const result = await auditPath(inputPath, {
          type: options.type,
          configPath: options.config,
          changedSince: options.changedSince,
          policyPath: options.policy,
          baselinePath: options.baseline,
          schemaVersion: options.schemaVersion,
          identityRoot: options.identityRoot,
          onSource:
            options.schemaVersion === '2' && options.format === 'html'
              ? (path, source) => sources.set(path, source)
              : undefined,
        });
        const semantic = options.semanticReport
          ? await loadSemanticReport(options.semanticReport)
          : undefined;
        const mutation = options.mutationReport
          ? await loadMutationReport(options.mutationReport)
          : undefined;
        const evidence: EvidenceEnvelope[] = [];
        if (options.evidence.length > 0) {
          await protectEvidenceInputs(inputPath, options.evidence);
        }
        for (const path of options.evidence) {
          evidence.push(await loadEvidenceEnvelope(path));
        }
        if (evidence.length > 0) {
          validateEvidenceSubjects(evidence, result.tests);
        }
        const rendered = { ...result, semantic, mutation };
        const text =
          options.format === 'json'
            ? renderJson(rendered)
            : options.format === 'html'
              ? renderHtml(
                  rendered,
                  locale,
                  sources,
                  evidence.length > 0 ? evidence : undefined,
                )
              : renderText(
                  rendered,
                  locale,
                  evidence.length > 0 ? evidence : undefined,
                );
        const outputPath =
          options.output ?? defaultReportOutputPath(options.format, locale);
        if (outputPath) {
          await protectReportInputs(inputPath, outputPath, [
            options.config,
            options.policy,
            options.baseline,
            options.semanticReport,
            options.mutationReport,
            ...options.evidence,
          ]);
          await writeReport(outputPath, text);
          if (options.printOutputPath)
            io.stderr(`Report written to: ${resolve(outputPath)}\n`);
        } else io.stdout(text);
        resultCode =
          result.summary.invalid > 0 ? 2 : result.summary.fake > 0 ? 1 : 0;
      },
    );

  program
    .command('benchmark')
    .description('Run versioned source-only benchmark fixtures')
    .argument(
      '[manifest]',
      'benchmark manifest path',
      'benchmarks/manifest.json',
    )
    .addOption(
      new Option('--format <format>', 'benchmark output format')
        .choices(['text', 'json'])
        .default('text'),
    )
    .action(
      async (
        manifestPath: string,
        options: { readonly format: 'text' | 'json' },
      ) => {
        const result = await runBenchmark(manifestPath);
        if (options.format === 'json') {
          io.stdout(`${JSON.stringify(result, null, 2)}\n`);
        } else {
          io.stdout(renderBenchmarkText(result));
        }
        resultCode = result.status === 'failed' ? 1 : 0;
      },
    );

  program
    .command('decision')
    .description(
      'Convert a versioned static audit snapshot into an advisory decision',
    )
    .argument('<envelope>', 'versioned static-audit decision envelope')
    .action(async (envelope: string) => {
      const decision = createAdvisoryDecision(
        await loadDecisionEnvelope(envelope),
      );
      io.stdout(`${JSON.stringify(decision, null, 2)}\n`);
      resultCode = 0;
    });

  program
    .command('evidence-from-stryker')
    .description(
      'Convert a Stryker mutation JSON report into a v1.5 mutation evidence envelope',
    )
    .argument('<strykerReport>', 'Stryker mutation-testing JSON report path')
    .requiredOption(
      '--review <path>',
      'v2 static review JSON path used to map tests to testId',
    )
    .option('-o, --output <path>', 'write evidence JSON to file')
    .action(
      async (
        strykerReport: string,
        options: { readonly review: string; readonly output?: string },
      ) => {
        const envelope = await loadStrykerEvidence(
          strykerReport,
          options.review,
        );
        const serialized = `${JSON.stringify(envelope, null, 2)}\n`;
        if (options.output) {
          await protectReportInputs(strykerReport, options.output, [
            options.review,
          ]);
          await writeReport(options.output, serialized);
        } else {
          io.stdout(serialized);
        }
        resultCode = 0;
      },
    );

  program
    .command('evidence-from-runtime')
    .description(
      'Convert a Vitest/Jest JSON, Playwright JSON, or JUnit XML report into a v1.5 runtime evidence envelope',
    )
    .argument(
      '<runtimeReport>',
      'Vitest/Jest JSON, Playwright JSON, or JUnit XML report path',
    )
    .requiredOption(
      '--review <path>',
      'v2 static review JSON path used to map tests to testId',
    )
    .option('-o, --output <path>', 'write evidence JSON to file')
    .action(
      async (
        runtimeReport: string,
        options: { readonly review: string; readonly output?: string },
      ) => {
        const envelope = await loadRuntimeEvidence(
          runtimeReport,
          options.review,
        );
        const serialized = `${JSON.stringify(envelope, null, 2)}\n`;
        if (options.output) {
          await protectReportInputs(runtimeReport, options.output, [
            options.review,
          ]);
          await writeReport(options.output, serialized);
        } else {
          io.stdout(serialized);
        }
        resultCode = 0;
      },
    );

  program
    .command('gate')
    .description(
      'Apply an explicit FAKE-only policy gate to a static audit snapshot',
    )
    .argument('<policy>', 'versioned gate policy JSON')
    .argument('<audit>', 'versioned static-audit envelope JSON')
    .action(async (policyPath: string, auditPath: string) => {
      const result = createGateResult(
        await loadGatePolicy(policyPath),
        await loadDecisionEnvelope(auditPath),
      );
      io.stdout(`${JSON.stringify(result, null, 2)}\n`);
      resultCode = result.status === 'blocked' ? 1 : 0;
    });

  try {
    await program.parseAsync(['node', 'ata', ...args]);
    return resultCode;
  } catch (error) {
    if (error instanceof CommanderError) {
      return error.exitCode === 0 ? 0 : 2;
    }
    if (error instanceof InputPathError) {
      io.stderr(`Error: ${error.message}\n`);
      return 2;
    }
    if (error instanceof ChangedFilesError) {
      io.stderr(`Error: ${error.message}\n`);
      return 2;
    }
    if (error instanceof MutationReportError) {
      io.stderr(`Error: ${error.message}\n`);
      return 2;
    }
    if (error instanceof SemanticReportError) {
      io.stderr(`Error: ${error.message}\n`);
      return 2;
    }
    if (error instanceof EvidenceError) {
      io.stderr(`Error: ${error.message}\n`);
      return 2;
    }
    if (error instanceof PolicyError) {
      io.stderr(`Error: ${error.message}\n`);
      return 2;
    }
    if (error instanceof BaselineError) {
      io.stderr(`Error: ${error.message}\n`);
      return 2;
    }
    if (error instanceof DecisionError) {
      io.stderr(`Error: ${error.message}\n`);
      return 2;
    }
    if (error instanceof GatePolicyError || error instanceof GateError) {
      io.stderr(`Error: ${error.message}\n`);
      return 2;
    }
    if (error instanceof BenchmarkError) {
      io.stderr(`Error: ${error.message}\n`);
      return 2;
    }
    throw error;
  }
}

async function protectEvidenceInputs(
  inputPath: string,
  evidencePaths: readonly string[],
): Promise<void> {
  try {
    const input = await stat(inputPath);
    const discovered = input.isDirectory() ? await scanFiles(inputPath) : [];
    const protectedTargets = [inputPath, ...discovered];
    const targetStats = await Promise.all(
      protectedTargets.map(async (target) => {
        const stats = await stat(target).catch((error: unknown) => {
          if (isFileSystemError(error) && error.code === 'ENOENT') {
            return undefined;
          }
          throw error;
        });
        return { path: target, resolved: resolve(target), stats };
      }),
    );
    const seenResolved = new Set<string>();
    const seenInodes = new Set<string>();
    for (const evidencePath of evidencePaths) {
      const evidenceResolved = resolve(evidencePath);
      const evidenceStats = await stat(evidencePath).catch(() => undefined);
      const inodeKey =
        evidenceStats !== undefined && evidenceStats.ino !== 0
          ? `${evidenceStats.dev}:${evidenceStats.ino}`
          : undefined;
      if (
        seenResolved.has(evidenceResolved) ||
        (inodeKey !== undefined && seenInodes.has(inodeKey))
      ) {
        throw new InputPathError(`Duplicate evidence path: ${evidencePath}`);
      }
      seenResolved.add(evidenceResolved);
      if (inodeKey !== undefined) seenInodes.add(inodeKey);

      for (const target of targetStats) {
        if (
          evidenceResolved === target.resolved ||
          (evidenceStats !== undefined &&
            target.stats !== undefined &&
            evidenceStats.ino !== 0 &&
            evidenceStats.dev === target.stats.dev &&
            evidenceStats.ino === target.stats.ino)
        ) {
          throw new InputPathError(
            `Evidence path conflicts with input: ${evidencePath}`,
          );
        }
      }
    }
  } catch (error) {
    if (error instanceof InputPathError) throw error;
    if (!isFileSystemError(error)) throw error;
    throw new InputPathError(`Input path cannot be read: ${inputPath}`);
  }
}

async function protectReportInputs(
  inputPath: string,
  outputPath: string,
  otherPaths: readonly (string | undefined)[],
): Promise<void> {
  const output = await stat(outputPath).catch((error: unknown) => {
    if (!isFileSystemError(error)) throw error;
    if (error.code === 'ENOENT') return undefined;
    throw new InputPathError(`Report cannot be written: ${outputPath}`);
  });
  if (!output) return;

  try {
    const input = await stat(inputPath);
    const files = input.isDirectory() ? await scanFiles(inputPath) : [];
    const paths = [inputPath, ...files, ...otherPaths];
    for (const path of paths) {
      if (!path) continue;
      const protectedFile = await stat(path);
      if (
        resolve(path) === resolve(outputPath) ||
        (output.ino !== 0 &&
          output.dev === protectedFile.dev &&
          output.ino === protectedFile.ino)
      ) {
        throw new InputPathError(`Report output conflicts with input: ${path}`);
      }
    }
  } catch (error) {
    if (error instanceof InputPathError) throw error;
    if (!isFileSystemError(error)) throw error;
    throw new InputPathError(`Input path cannot be read: ${inputPath}`);
  }
}

async function writeReport(path: string, text: string): Promise<void> {
  const temporary = join(
    dirname(path),
    `.${basename(path)}.${randomUUID()}.tmp`,
  );
  let created = false;
  try {
    const file = await open(temporary, 'wx');
    created = true;
    try {
      await file.writeFile(text, 'utf8');
    } finally {
      await file.close();
    }
    await rename(temporary, path);
  } catch (error) {
    if (created) await rm(temporary, { force: true }).catch(() => undefined);
    if (!isFileSystemError(error)) throw error;
    throw new InputPathError(`Report cannot be written: ${path}`);
  }
}

function createProgram(io: CliIo): Command {
  return new Command()
    .name('ata')
    .description(
      'Deterministic static analysis for JavaScript and TypeScript tests',
    )
    .version(readPackageVersion())
    .exitOverride()
    .configureOutput({
      writeOut: io.stdout,
      writeErr: io.stderr,
    });
}

function readPackageVersion(): string {
  try {
    return parsePackageVersion(
      JSON.parse(
        readFileSync(
          new globalThis.URL('../package.json', import.meta.url),
          'utf8',
        ),
      ),
    );
  } catch (error) {
    if (error instanceof InputPathError) throw error;
    throw new InputPathError('Package manifest cannot be read.');
  }
}

export function parsePackageVersion(value: unknown): string {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    typeof (value as { version?: unknown }).version !== 'string' ||
    (value as { version: string }).version.trim() === ''
  ) {
    throw new InputPathError('Package manifest does not contain a version.');
  }
  return (value as { version: string }).version;
}

function parseReportLocale(value: string): ReportLocale {
  if (value === 'en' || value === 'zh-CN') return value;
  throw new InputPathError('Unsupported locale. Use en or zh-CN.');
}

const entryPoint = process.argv[1];
if (
  entryPoint &&
  import.meta.url === pathToFileURL(realpathSync(entryPoint)).href
) {
  void runCli(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
