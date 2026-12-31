import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { auditPath } from '../../src/core/audit';

const events = vi.hoisted(() => [] as string[]);

vi.mock('../../src/core/extractor', () => ({
  extractTestsWithDiagnostics(path: string) {
    const name = basename(path);
    events.push(`extract ${name}`);
    return {
      tests: [
        {
          filePath: path,
          name,
          framework: 'vitest',
          type: 'unknown',
          line: 1,
          source: '() => {}',
          body: '{}',
        },
      ],
      diagnostics: [],
      candidateRegistrations: 1,
    };
  },
}));

vi.mock('../../src/core/rule-engine', () => ({
  evaluateRules(test: { name: string }) {
    events.push(`evaluate ${test.name}`);
    return [];
  },
}));

it('evaluates each file before retaining the next parsed source', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ata-file-lifetime-'));
  try {
    await writeFile(join(root, 'a.test.ts'), '');
    await writeFile(join(root, 'b.test.ts'), '');
    await auditPath(root, 'unit');
    expect(events).toEqual([
      'extract a.test.ts',
      'evaluate a.test.ts',
      'extract b.test.ts',
      'evaluate b.test.ts',
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
