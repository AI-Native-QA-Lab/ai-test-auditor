import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { auditPath } from '../../src/core/audit';

const fixtures = vi.hoisted(() => ({
  scanned: [] as string[],
  changed: [] as string[],
  reads: 0,
}));

vi.mock('../../src/core/scanner', () => ({
  scanFiles: async () => fixtures.scanned,
}));
vi.mock('../../src/core/changed-files', () => ({
  selectChangedFiles: async () => ({
    mode: 'changed-since',
    requestedBaseRef: 'HEAD',
    baseCommit: 'fixture',
    files: new Proxy(fixtures.changed, {
      get(target, key, receiver) {
        if (typeof key === 'string' && /^\d+$/.test(key)) fixtures.reads++;
        return Reflect.get(target, key, receiver);
      },
    }),
  }),
}));
vi.mock('../../src/core/extractor', () => ({
  extractTestsWithDiagnostics: () => ({
    tests: [],
    diagnostics: [],
    candidateRegistrations: 0,
  }),
}));

it('selects changed files with linear membership reads', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ata-selection-count-'));
  try {
    fixtures.scanned = Array.from({ length: 200 }, (_, index) =>
      join(root, `${index}.test.ts`),
    );
    fixtures.changed = fixtures.scanned
      .filter((_, index) => index % 2 === 0)
      .reverse();
    fixtures.reads = 0;
    const result = await auditPath(root, { changedSince: 'HEAD' });
    expect(result.selection?.files).toEqual([...fixtures.changed].sort());
    expect(fixtures.reads).toBeLessThanOrEqual(fixtures.changed.length * 2);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
