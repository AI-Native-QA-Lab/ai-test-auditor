import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { auditPath } from '../../src/core/audit';
import { parseDecisionEnvelope } from '../../src/core/decision';
import { createGateResult } from '../../src/core/gate';

const policy = {
  version: '1',
  id: 'gate',
  mode: 'gate',
  blockOn: ['FAKE'],
} as const;

async function snapshot(source: string) {
  const root = await mkdtemp(join(tmpdir(), 'ata-v1-compatibility-'));
  try {
    const file = join(root, 'example.test.ts');
    await writeFile(file, source);
    const { tests, findings, summary } = await auditPath(file, 'unit');
    return { version: '1', audit: { tests, findings, summary } };
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

it.each([
  ["test('a', () => expect(value).toBe(1));", 'passed'],
  ["test('a', () => expect(value).toBeTruthy());", 'passed'],
  ["function named() { expect(1).toBe(1); } test('a', named);", 'blocked'],
  ["describe('suite', () => test('a', () => expect(1).toBe(1)));", 'blocked'],
] as const)(
  'keeps representable v1 snapshots valid',
  async (source, status) => {
    const envelope = parseDecisionEnvelope(await snapshot(source));
    expect(createGateResult(policy, envelope).status).toBe(status);
  },
);

it.each([
  "test('a', () => expect(value).toBeTruthy()); test('b', () => expect(value).toBe(1));",
  "function check() { expect(1).toBe(1); }\ntest('a', () => check());",
  "function check() { expect(1).toBe(1); }\ntest('a', () => check()); test('b', () => check());",
])(
  'records v1 rejection when line association cannot match',
  async (source) => {
    const envelope = await snapshot(source);
    expect(() => parseDecisionEnvelope(envelope)).toThrow();
  },
);

it('records that same-line v1 acceptance cannot establish helper ownership', async () => {
  const envelope = await snapshot(
    "function check() { expect(1).toBe(1); } test('a', () => check()); test('b', () => check());",
  );
  expect(createGateResult(policy, parseDecisionEnvelope(envelope)).status).toBe(
    'blocked',
  );
});

it('cannot distinguish swapped helper owners in identical v1 snapshots', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ata-v1-counterexample-'));
  const file = join(root, 'example.test.ts');
  try {
    const registrations = "test('a', () => bad()); test('b', () => ok());";
    await writeFile(
      file,
      'function bad() { expect(1).toBe(1); } function ok() { expect(2).toBe(3); }\n' +
        registrations,
    );
    const first = await auditPath(file, 'unit');
    await writeFile(
      file,
      'function bad() { expect(2).toBe(3); } function ok() { expect(1).toBe(1); }\n' +
        registrations,
    );
    const second = await auditPath(file, 'unit');
    expect({
      tests: first.tests,
      findings: first.findings,
      summary: first.summary,
    }).toEqual({
      tests: second.tests,
      findings: second.findings,
      summary: second.summary,
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
