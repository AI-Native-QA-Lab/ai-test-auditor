import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { auditPath } from '../../src/core/audit';
import { parseDecisionEnvelope } from '../../src/core/decision';

it('records the v1 score and ownership limits of the identity proposal examples', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ata-identity-examples-'));
  const path = join(root, 'example.test.ts');
  try {
    for (const [source, fake, unassessed, score, accepted] of [
      ["test('a', () => { expect(1).toBe(1); });", 1, 0, 75, true],
      [
        "function check() { expect(1).toBe(1); }\ntest('a', () => { check(); });\ntest('b', () => { expect(value).toBe(expected); });",
        1,
        1,
        75,
        false,
      ],
      [
        "function check() { expect(1).toBe(1); }\ntest('a', () => { check(); });\ntest('b', () => { check(); });",
        2,
        0,
        50,
        false,
      ],
    ] as const) {
      await writeFile(path, source);
      const { tests, findings, summary } = await auditPath(path, 'unit');
      expect(summary).toMatchObject({
        fake,
        unassessed,
        fakeTestRatio: 100,
        trustScore: score,
      });
      expect(findings).toHaveLength(fake);
      const parse = () =>
        parseDecisionEnvelope({
          version: '1',
          audit: { tests, findings, summary },
        });
      if (accepted) expect(parse).not.toThrow();
      else expect(parse).toThrow();
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
