import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { runCli } from '../../src/cli';

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
  );
});

async function invoke(args: string[]) {
  let stdout = '';
  let stderr = '';
  const code = await runCli(args, {
    stdout: (text) => {
      stdout += text;
    },
    stderr: (text) => {
      stderr += text;
    },
  });
  return { code, stdout, stderr };
}

it.each([
  ['unassessed', "test('x', () => { expect(value).toBe('ready'); });", 0, 0, 0],
  ['weak', "test('x', () => { expect(value).toBeTruthy(); });", 0, 0, 0],
  [
    'opaque assertion',
    "test('x', () => { opaque(() => expect(value).toBe('ready')); });",
    0,
    0,
    0,
  ],
  [
    'repeated property',
    "test('x', () => { expect(value.id).toEqual(value.id); });",
    0,
    0,
    0,
  ],
  ['fake', "test('x', () => { expect(1).toBe(1); });", 1, 0, 1],
  [
    'named callback',
    "function callback() { expect(1).toBe(1); } test('x', callback);",
    1,
    0,
    1,
  ],
  [
    'nested suite',
    "describe('suite', () => { test('x', () => { expect(1).toBe(1); }); });",
    1,
    0,
    1,
  ],
  [
    'ambiguous same-line shared helper',
    "function check() { expect(1).toBe(1); } test('a', () => check()); test('b', () => check());",
    1,
    2,
    2,
  ],
  ['invalid', 'const broken = ;', 2, 0, 2],
] as const)(
  'projects %s source through review, decision and gate',
  async (name, source, reviewCode, decisionCode, gateCode) => {
    const root = await mkdtemp(join(tmpdir(), 'ata-chain-'));
    roots.push(root);
    const input = join(root, 'example.test.ts');
    const envelope = join(root, 'envelope.json');
    const policy = join(root, 'policy.json');
    await writeFile(input, "import { test, expect } from 'vitest';\n" + source);
    await writeFile(
      policy,
      JSON.stringify({
        version: '1',
        id: 'test-gate',
        mode: 'gate',
        blockOn: ['FAKE'],
      }),
    );

    const review = await invoke([
      'review',
      input,
      '--type',
      'unit',
      '--format',
      'json',
    ]);
    expect(review.code, name).toBe(reviewCode);
    const { tests, findings, summary } = JSON.parse(review.stdout);
    await writeFile(
      envelope,
      JSON.stringify({ version: '1', audit: { tests, findings, summary } }),
    );
    const decision = await invoke(['decision', envelope]);
    const gate = await invoke(['gate', policy, envelope]);
    expect(decision.code, decision.stderr).toBe(decisionCode);
    expect(gate.code, gate.stderr).toBe(gateCode);
  },
);
