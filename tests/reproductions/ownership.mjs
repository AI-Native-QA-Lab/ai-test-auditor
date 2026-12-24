import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { spawnSync } from 'node:child_process';
import console from 'node:console';
import process from 'node:process';

const cli = fileURLToPath(new URL('../../dist/cli.js', import.meta.url));
const policy = fileURLToPath(
  new URL('../../.github/ata-gate-policy.json', import.meta.url),
);
const root = await mkdtemp(join(tmpdir(), 'ata-ownership-repro-'));
const cases = [
  {
    name: 'same-line weak',
    source:
      "test('a', () => { expect(value).toBeTruthy(); }); test('b', () => { expect(value).toBe(1); });",
    expected: [0, 0, 0],
  },
  {
    name: 'file-local helper',
    source:
      "function verify() { expect(1).toBe(1); }\ntest('x', () => { verify(); });",
    expected: [1, 0, 1],
  },
  {
    name: 'shared file-local helper',
    source:
      "function verify() { expect(1).toBe(1); }\ntest('a', () => { verify(); });\ntest('b', () => { verify(); });",
    expected: [1, 0, 1],
  },
  {
    name: 'named callback',
    source: "function callback() { expect(1).toBe(1); }\ntest('x', callback);",
    expected: [1, 0, 1],
  },
  {
    name: 'nested suite',
    source:
      "describe('suite', () => { test('x', () => { expect(1).toBe(1); }); });",
    expected: [1, 0, 1],
  },
];

function run(args) {
  const result = spawnSync(process.execPath, [cli, ...args], {
    encoding: 'utf8',
  });
  if (result.error) throw result.error;
  return result;
}

try {
  for (const [index, item] of cases.entries()) {
    const source = join(root, `case-${index}.test.ts`);
    const envelope = join(root, `case-${index}.json`);
    await writeFile(
      source,
      "import { test, describe, expect } from 'vitest';\n" + item.source,
    );
    const review = run([
      'review',
      source,
      '--type',
      'unit',
      '--format',
      'json',
    ]);
    if (!review.stdout)
      throw new Error(review.stderr || 'Review produced no JSON.');
    const { tests, findings, summary } = JSON.parse(review.stdout);
    await writeFile(
      envelope,
      JSON.stringify({ version: '1', audit: { tests, findings, summary } }),
    );
    const decision = run(['decision', envelope]);
    const gate = run(['gate', policy, envelope]);
    const actual = [review.status, decision.status, gate.status];
    const passed = actual.every(
      (code, position) => code === item.expected[position],
    );
    console.log(
      `${passed ? 'PASS' : 'FAIL'} ${item.name}: review/decision/gate ${actual.join('/')} (expected ${item.expected.join('/')})`,
    );
    if (!passed) process.exitCode = 1;
  }

  const source = join(root, 'counterexample.test.ts');
  const prefix = "import { test, expect } from 'vitest';\n";
  const registrations =
    "test('a', () => { bad(); }); test('b', () => { ok(); });\n";
  const snapshots = [];
  for (const helpers of [
    'function bad() { expect(1).toBe(1); } function ok() { expect(2).toBe(3); }\n',
    'function bad() { expect(2).toBe(3); } function ok() { expect(1).toBe(1); }\n',
  ]) {
    await writeFile(source, prefix + helpers + registrations);
    const review = run([
      'review',
      source,
      '--type',
      'unit',
      '--format',
      'json',
    ]);
    if (!review.stdout)
      throw new Error(review.stderr || 'Review produced no JSON.');
    const { tests, findings, summary } = JSON.parse(review.stdout);
    snapshots.push(JSON.stringify({ tests, findings, summary }));
  }
  const identical = snapshots[0] === snapshots[1];
  console.log(
    `${identical ? 'REPRODUCED' : 'CHANGED'}: swapped helper owners have ${identical ? 'identical' : 'different'} v1 snapshots`,
  );
  if (!identical) process.exitCode = 1;
} finally {
  await rm(root, { recursive: true, force: true });
}
