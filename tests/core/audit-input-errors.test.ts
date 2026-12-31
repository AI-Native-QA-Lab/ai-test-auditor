import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { auditPath, InputPathError } from '../../src/core/audit';

vi.mock('../../src/core/extractor', () => ({
  extractTestsWithDiagnostics: (path: string) => {
    if (path.endsWith('unexpected.test.ts')) {
      throw new Error('unexpected analyzer failure');
    }
    throw Object.assign(new Error('permission denied'), {
      code: 'EACCES',
      syscall: 'open',
      path,
    });
  },
}));

let root: string;

afterEach(async () => {
  if (root) await rm(root, { recursive: true, force: true });
});

async function input(name: string): Promise<string> {
  root = await mkdtemp(join(tmpdir(), 'ata-input-errors-'));
  const path = join(root, name);
  await writeFile(path, '');
  return path;
}

it('reports a source read failure with the affected file path', async () => {
  const path = await input('blocked.test.ts');
  await expect(auditPath(path)).rejects.toThrow(InputPathError);
  await expect(auditPath(path)).rejects.toThrow(path);
});

it('propagates unexpected analyzer errors', async () => {
  const path = await input('unexpected.test.ts');
  await expect(auditPath(path)).rejects.toThrow('unexpected analyzer failure');
  await expect(auditPath(path)).rejects.not.toBeInstanceOf(InputPathError);
});
