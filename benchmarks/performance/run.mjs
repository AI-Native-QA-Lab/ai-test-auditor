import { spawnSync } from 'node:child_process';
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { availableParallelism, cpus, release, tmpdir, totalmem } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { instrumentJavaScript } from './instrument.mjs';
import { buildWorkload, workloadKinds } from './workloads.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const project = resolve(here, '../..');
const { values } = parseArgs({
  options: {
    sizes: { type: 'string', default: '100,200,400,1000' },
    kinds: { type: 'string', default: workloadKinds.join(',') },
    repetitions: { type: 'string', default: '1' },
    'timeout-ms': { type: 'string', default: '180000' },
    output: { type: 'string' },
  },
});
const sizes = values.sizes.split(',').map(Number);
const kinds = values.kinds.split(',');
const repetitions = Number(values.repetitions);
const timeout = Number(values['timeout-ms']);
if (
  sizes.some((size) => !Number.isSafeInteger(size) || size < 1) ||
  kinds.some((kind) => !workloadKinds.includes(kind)) ||
  !Number.isSafeInteger(repetitions) ||
  repetitions < 1 ||
  !Number.isSafeInteger(timeout) ||
  timeout < 1
)
  throw new RangeError('Invalid sizes, kinds, repetitions or timeout.');

async function instrumentDistribution(destination) {
  await cp(join(project, 'dist'), destination, { recursive: true });
  await writeFile(join(destination, 'package.json'), '{"type":"module"}\n');
  await symlink(
    join(project, 'node_modules'),
    join(destination, 'node_modules'),
    'dir',
  );
  let creations = 0;
  async function visit(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) await visit(path);
      else if (entry.isFile() && entry.name.endsWith('.js')) {
        const source = await readFile(path, 'utf8');
        creations += source.split('ts.createSourceFile(').length - 1;
        const name = relative(destination, path).split('\\').join('/');
        await writeFile(path, instrumentJavaScript(source, name));
      }
    }
  }
  await visit(destination);
  if (creations === 0)
    throw new Error('No compiled source creation calls were found.');
}

function sample(distribution, input, mode) {
  const child = spawnSync(
    process.execPath,
    [join(here, 'worker.mjs'), distribution, input, mode],
    {
      encoding: 'utf8',
      timeout,
      maxBuffer: 1024 * 1024,
    },
  );
  if (child.error || child.status !== 0) {
    const detail =
      child.error?.code === 'ETIMEDOUT'
        ? 'timed out'
        : child.stderr || child.error?.message || `exit ${child.status}`;
    throw new Error(String(detail).slice(0, 1000));
  }
  return JSON.parse(child.stdout);
}

const temporary = await mkdtemp(join(tmpdir(), 'ata-performance-'));
const results = [];
try {
  const instrumented = join(temporary, 'instrumented');
  await instrumentDistribution(instrumented);
  for (const kind of kinds)
    for (const callbacks of sizes) {
      const files = buildWorkload(kind, callbacks);
      const input = join(temporary, 'input');
      await mkdir(input);
      for (const file of files)
        await writeFile(join(input, file.path), file.source);
      const bytes = files.reduce(
        (total, file) => total + Buffer.byteLength(file.source),
        0,
      );
      const samples = [];
      for (let iteration = 0; iteration < repetitions; iteration++) {
        try {
          const plain = sample(join(project, 'dist'), input, 'plain');
          const measured = sample(instrumented, input, 'instrumented');
          if (
            plain.tests !== callbacks ||
            plain.digest !== measured.digest ||
            !measured.counts?.astCreations ||
            !measured.counts?.traversals
          ) {
            throw new Error(
              'Output equivalence or instrumentation validation failed.',
            );
          }
          samples.push({
            status: 'PASS',
            elapsedMs: plain.elapsedMs,
            peakRssKiB: plain.peakRssKiB,
            instrumentedElapsedMs: measured.elapsedMs,
            instrumentedPeakRssKiB: measured.peakRssKiB,
            ...measured.counts,
            tests: plain.tests,
            findings: plain.findings,
          });
        } catch (error) {
          samples.push({ status: 'FAIL', reason: String(error.message) });
          process.exitCode = 1;
        }
      }
      results.push({ kind, callbacks, files: files.length, bytes, samples });
      process.stderr.write(
        `${kind} ${callbacks}: ${samples.map((item) => item.status).join(', ')}\n`,
      );
      await rm(input, { recursive: true });
    }
  const report = {
    version: 1,
    generatedAt: new Date().toISOString(),
    environment: {
      node: process.version,
      platform: process.platform,
      release: release(),
      arch: process.arch,
      cpu: cpus()[0]?.model,
      parallelism: availableParallelism(),
      totalMemoryBytes: totalmem(),
    },
    settings: { sizes, kinds, repetitions, timeoutMs: timeout },
    results,
  };
  const json = JSON.stringify(report, null, 2) + '\n';
  if (values.output) await writeFile(resolve(values.output), json);
  else process.stdout.write(json);
} finally {
  await rm(temporary, { recursive: true, force: true });
}
