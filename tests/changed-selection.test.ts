import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';
import { runCli } from '../src/cli';
import {
  ChangedFilesError,
  selectChangedFiles,
} from '../src/core/changed-files';
import { auditPath } from '../src/core/audit';

const run = promisify(execFile);
const roots: string[] = [];
const testSource = "import { test } from 'vitest'; test('case', () => {});\n";

afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
  );
});

async function repository(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'ata-changed-'));
  roots.push(root);
  await run('git', ['init', '-q', root]);
  await run('git', ['-C', root, 'config', 'user.email', 'test@example.com']);
  await run('git', ['-C', root, 'config', 'user.name', 'Test']);
  await writeFile(join(root, '.gitignore'), 'ignored.test.ts\n');
  await writeFile(join(root, 'tracked.test.ts'), testSource);
  await writeFile(join(root, 'deleted.test.ts'), testSource);
  await run('git', ['-C', root, 'add', '.']);
  await run('git', ['-C', root, 'commit', '-qm', 'initial']);
  return root;
}

describe('changed-file selection', () => {
  it('protects an unchanged test file excluded by changed-file selection', async () => {
    const root = await repository();
    const unchanged = join(root, 'tracked.test.ts');
    let stderr = '';
    const code = await runCli(
      ['review', root, '--changed-since', 'HEAD', '--output', unchanged],
      {
        stdout: () => undefined,
        stderr: (text) => {
          stderr += text;
        },
      },
    );

    expect(code).toBe(2);
    expect(stderr).toContain('Report output conflicts with input');
    expect(await readFile(unchanged, 'utf8')).toBe(testSource);
  });

  it('includes staged, unstaged, and untracked current files but excludes ignored and deleted files', async () => {
    const root = await repository();
    await writeFile(
      join(root, 'tracked.test.ts'),
      `${testSource}// unstaged\n`,
    );
    await writeFile(join(root, 'staged.test.ts'), testSource);
    await run('git', ['-C', root, 'add', 'staged.test.ts']);
    await writeFile(join(root, 'untracked.test.ts'), testSource);
    await writeFile(join(root, 'space name.test.ts'), testSource);
    await writeFile(join(root, 'line\nbreak.test.ts'), testSource);
    await writeFile(join(root, 'ignored.test.ts'), testSource);
    await rm(join(root, 'deleted.test.ts'));

    const selection = await selectChangedFiles(root, 'HEAD');

    expect(selection.files.map((file) => file.slice(root.length + 1))).toEqual([
      'line\nbreak.test.ts',
      'space name.test.ts',
      'staged.test.ts',
      'tracked.test.ts',
      'untracked.test.ts',
    ]);
  });

  it('intersects changed files with the configured test-file selection', async () => {
    const root = await repository();
    await writeFile(join(root, 'tracked.test.ts'), `${testSource}// changed\n`);
    await writeFile(join(root, 'second.test.ts'), testSource);
    const config = join(root, 'ata.config.json');
    await writeFile(config, '{"exclude":["tracked.test.ts"]}');

    const result = await auditPath(root, {
      changedSince: 'HEAD',
      configPath: config,
    });

    expect(result.selection?.files).toEqual([join(root, 'second.test.ts')]);
  });

  it('selects a rename destination in a nested directory', async () => {
    const root = await repository();
    await run('mkdir', ['-p', join(root, 'nested')]);
    await run('git', [
      '-C',
      root,
      'mv',
      'tracked.test.ts',
      'nested/renamed.test.ts',
    ]);

    const selection = await selectChangedFiles(root, 'HEAD');

    expect(selection.files).toContain(join(root, 'nested', 'renamed.test.ts'));
    expect(selection.files).not.toContain(join(root, 'tracked.test.ts'));
  });

  it('resolves changed files relative to a nested review directory', async () => {
    const root = await repository();
    const nested = join(root, 'tests');
    await mkdir(nested);
    await writeFile(join(nested, 'changed.test.ts'), testSource);
    await run('git', ['-C', root, 'add', 'tests/changed.test.ts']);
    await run('git', ['-C', root, 'commit', '-qm', 'add nested test']);
    await writeFile(
      join(nested, 'changed.test.ts'),
      `${testSource}// changed\n`,
    );

    const selection = await selectChangedFiles(nested, 'HEAD');

    expect(selection.files).toEqual([join(nested, 'changed.test.ts')]);
  });

  it('keeps ignored directories and files outside a nested review out of selection', async () => {
    const root = await repository();
    const nested = join(root, 'tests');
    const generated = join(nested, 'dist');
    await mkdir(generated, { recursive: true });
    await writeFile(join(nested, 'inside.test.ts'), testSource);
    await writeFile(join(generated, 'generated.test.ts'), testSource);
    await run('git', ['-C', root, 'add', '-f', 'tests']);
    await run('git', ['-C', root, 'commit', '-qm', 'add nested files']);
    await writeFile(
      join(nested, 'inside.test.ts'),
      `${testSource}// changed\n`,
    );
    await writeFile(
      join(generated, 'generated.test.ts'),
      `${testSource}// changed\n`,
    );
    await writeFile(join(root, 'tracked.test.ts'), `${testSource}// changed\n`);

    const result = await auditPath(nested, { changedSince: 'HEAD' });
    expect(result.selection?.files).toEqual([join(nested, 'inside.test.ts')]);
  });

  it('turns an invalid ref into a controlled CLI input error', async () => {
    const root = await repository();
    await expect(
      selectChangedFiles(root, 'missing-ref'),
    ).rejects.toBeInstanceOf(ChangedFilesError);
    let stderr = '';
    const code = await runCli(
      ['review', root, '--changed-since', 'missing-ref'],
      {
        stdout: () => undefined,
        stderr: (text) => {
          stderr += text;
        },
      },
    );

    expect(code).toBe(2);
    expect(stderr).toContain('Changed-since ref');
  });
});
