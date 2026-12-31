import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { runCli } from '../../src/cli';

const faults = vi.hoisted(() => ({ stage: '' }));

vi.mock('node:fs/promises', async (importOriginal) => {
  const fs = await importOriginal<typeof import('node:fs/promises')>();
  const ioError = (syscall: string) =>
    Object.assign(new Error('simulated ' + syscall + ' failure'), {
      code: 'EIO',
      syscall,
    });
  return {
    ...fs,
    open: async (...args: Parameters<typeof fs.open>) => {
      if (faults.stage === 'create') throw ioError('open');
      if (faults.stage === 'unexpected')
        throw new Error('unexpected write bug');
      const file = await fs.open(...args);
      if (faults.stage === 'write') {
        file.writeFile = async () => {
          throw ioError('write');
        };
      }
      return file;
    },
    rename: async (...args: Parameters<typeof fs.rename>) => {
      if (faults.stage === 'rename') throw ioError('rename');
      return fs.rename(...args);
    },
  };
});

const roots: string[] = [];
afterEach(async () => {
  faults.stage = '';
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
  );
});

it.each(['create', 'write', 'rename'])(
  'preserves the previous report and unrelated files after a %s failure',
  async (stage) => {
    const root = await mkdtemp(join(tmpdir(), 'ata-write-failure-'));
    roots.push(root);
    const input = join(root, 'example.test.ts');
    const output = join(root, 'report.json');
    const unrelated = join(root, '.report.json.tmp');
    await writeFile(input, "test('example', () => {});");
    await writeFile(output, 'previous report');
    await writeFile(unrelated, 'unrelated data');
    faults.stage = stage;
    let stderr = '';

    const code = await runCli(['review', input, '--output', output], {
      stdout: () => {},
      stderr: (text) => {
        stderr += text;
      },
    });

    expect(code).toBe(2);
    expect(stderr).toContain('Report cannot be written');
    expect(await readFile(output, 'utf8')).toBe('previous report');
    expect(await readFile(unrelated, 'utf8')).toBe('unrelated data');
    expect((await readdir(root)).sort()).toEqual([
      '.report.json.tmp',
      'example.test.ts',
      'report.json',
    ]);
  },
);

it('propagates unexpected report errors after cleanup', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ata-write-unexpected-'));
  roots.push(root);
  const input = join(root, 'example.test.ts');
  const output = join(root, 'report.json');
  await writeFile(input, "test('example', () => {});");
  await writeFile(output, 'previous report');
  faults.stage = 'unexpected';

  await expect(runCli(['review', input, '--output', output])).rejects.toThrow(
    'unexpected write bug',
  );
  expect(await readFile(output, 'utf8')).toBe('previous report');
  expect((await readdir(root)).sort()).toEqual([
    'example.test.ts',
    'report.json',
  ]);
});

it('replaces a report without leaving a temporary file', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ata-write-success-'));
  roots.push(root);
  const input = join(root, 'example.test.ts');
  const output = join(root, 'report.json');
  await writeFile(input, "test('example', () => {});");
  await writeFile(output, 'previous report');

  expect(
    await runCli([
      'review',
      input,
      '--type',
      'unit',
      '--format',
      'json',
      '--output',
      output,
    ]),
  ).toBe(1);
  expect(await readFile(output, 'utf8')).not.toBe('previous report');
  expect((await readdir(root)).sort()).toEqual([
    'example.test.ts',
    'report.json',
  ]);
});
