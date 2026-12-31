import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { cpus, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs, promisify } from 'node:util';
import { scanFiles } from '../../dist/core/scanner.js';
import { selectChangedFiles } from '../../dist/core/changed-files.js';

const run = promisify(execFile);
const { values } = parseArgs({
  options: {
    files: { type: 'string', default: '2000' },
    changed: { type: 'string', default: '100' },
    repetitions: { type: 'string', default: '5' },
    output: { type: 'string' },
  },
});
const files = Number(values.files);
const changed = Number(values.changed);
const repetitions = Number(values.repetitions);
if (
  ![files, changed, repetitions].every(
    (n) => Number.isSafeInteger(n) && n > 0,
  ) ||
  changed > files
) {
  throw new RangeError(
    'Expected positive counts with changed no greater than files.',
  );
}

const root = await mkdtemp(join(tmpdir(), 'ata-selection-performance-'));
const git = (...args) => run('git', ['-C', root, ...args], { timeout: 120000 });
const samples = [];
const elapsed = async (operation) => {
  const start = performance.now();
  const result = await operation();
  return { result, ms: Number((performance.now() - start).toFixed(2)) };
};
try {
  await git('init', '-q');
  for (let index = 0; index < files; index += 100) {
    await Promise.all(
      Array.from({ length: Math.min(100, files - index) }, (_, offset) =>
        writeFile(
          join(root, `case-${index + offset}.test.ts`),
          '// original\n',
        ),
      ),
    );
  }
  await git('add', '.');
  await git(
    '-c',
    'user.name=Selection benchmark',
    '-c',
    'user.email=benchmark@example.com',
    '-c',
    'core.hooksPath=/dev/null',
    'commit',
    '-qm',
    'baseline',
  );
  for (let index = 0; index < changed; index += 100) {
    await Promise.all(
      Array.from({ length: Math.min(100, changed - index) }, (_, offset) =>
        writeFile(join(root, `case-${index + offset}.test.ts`), '// changed\n'),
      ),
    );
  }
  const compare = async (selectFirst) => {
    let scanned, selection;
    const start = performance.now();
    if (selectFirst) {
      selection = await selectChangedFiles(root, 'HEAD');
      scanned = await scanFiles(root);
    } else {
      scanned = await scanFiles(root);
      selection = await selectChangedFiles(root, 'HEAD');
    }
    const selected = new Set(selection.files);
    const matches = scanned.filter((file) => selected.has(file));
    return {
      matches,
      ms: Number((performance.now() - start).toFixed(2)),
      scanned,
      selected: selection.files,
    };
  };
  for (let iteration = 0; iteration < repetitions; iteration++) {
    const first = await compare(iteration % 2 === 1);
    const second = await compare(iteration % 2 !== 1);
    const scanFirst = iteration % 2 === 0 ? first : second;
    const selectFirst = iteration % 2 === 0 ? second : first;
    if (
      JSON.stringify(scanFirst.matches) !==
        JSON.stringify(selectFirst.matches) ||
      scanFirst.matches.length !== changed
    ) {
      throw new Error('Selection order changed the result.');
    }
    const includes = await elapsed(() =>
      scanFirst.scanned.filter((file) => scanFirst.selected.includes(file)),
    );
    const set = await elapsed(() => {
      const selected = new Set(scanFirst.selected);
      return scanFirst.scanned.filter((file) => selected.has(file));
    });
    if (JSON.stringify(includes.result) !== JSON.stringify(set.result)) {
      throw new Error('Membership implementations differ.');
    }
    samples.push({
      scanFirstMs: scanFirst.ms,
      selectFirstMs: selectFirst.ms,
      includesMs: includes.ms,
      setMs: set.ms,
    });
  }
  const report = {
    generatedAt: new Date().toISOString(),
    environment: {
      node: process.version,
      platform: process.platform,
      arch: process.arch,
      cpu: cpus()[0]?.model,
    },
    files,
    changed,
    repetitions,
    samples,
  };
  const json = JSON.stringify(report, null, 2) + '\n';
  if (values.output) await writeFile(resolve(values.output), json);
  else process.stdout.write(json);
} finally {
  await rm(root, { recursive: true, force: true });
}
