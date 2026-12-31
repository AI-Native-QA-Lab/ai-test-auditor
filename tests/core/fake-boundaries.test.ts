import { expect, it } from 'vitest';
import { evaluateRules } from '../../src/core/rule-engine';
import type { TestCase } from '../../src/core/types';

function findings(body: string, options: Partial<TestCase> = {}) {
  return evaluateRules({
    filePath: 'example.test.ts',
    name: 'example',
    framework: 'vitest',
    type: 'unit',
    line: 1,
    source: `async () => { ${body} }`,
    body: `{ ${body} }`,
    ...options,
  });
}

function classifications(
  body: string,
  ruleId: string,
  options?: Partial<TestCase>,
) {
  return findings(body, options)
    .filter((finding) => finding.ruleId === ruleId)
    .map((finding) => finding.classification);
}

it.each(['false', '0', '""', '((true))', '0n'])(
  'ignores the unreachable nullish fallback after %s',
  (left) => {
    const body = `${left} ?? expect(1).toBe(1);`;
    expect(classifications(body, 'UT002')).toEqual([]);
    expect(classifications(body, 'UT001')).toEqual(['FAKE']);
  },
);

it('retains an assertion in a null fallback', () => {
  expect(classifications('null ?? expect(1).toBe(1);', 'UT002')).toEqual([
    'FAKE',
  ]);
});

it.each([
  'switch (mode) { case "a": break; expect(1).toBe(1); }',
  'switch (mode) { case "a": return; expect(1).toBe(1); }',
  'switch (mode) { default: throw new Error("stop"); expect(1).toBe(1); }',
])('ignores unreachable assertions in switch clauses: %s', (body) => {
  expect(classifications(body, 'UT002')).toEqual([]);
  expect(classifications(body, 'UT001')).toEqual(['FAKE']);
});

it.each([
  'switch (mode) { case "a": expect(1).toBe(1); break; }',
  'switch (mode) { default: expect(1).toBe(1); return; }',
  'switch (mode) { case (expect(1).toBe(1), "a"): break; }',
])('retains reachable assertions in switch clauses: %s', (body) => {
  expect(classifications(body, 'UT002')).toEqual(['FAKE']);
});

it('retains a reachable helper callback in a switch case expression', () => {
  const body =
    'function invoke(cb) { switch (mode) { case cb(): break; } } invoke(() => { expect(1).toBe(1); });';
  expect(classifications(body, 'UT002')).not.toContain('FAKE');
  expect(classifications(body, 'UT001')).toEqual(['WEAK']);
});

it('keeps a helper callback after a guard-clause early return uncertain', () => {
  const fakeBody =
    'function runIf(ok, cb) { if (!ok) return; cb(); } runIf(false, () => { expect(1).toBe(1); });';
  expect(classifications(fakeBody, 'UT002')).not.toContain('FAKE');
  expect(classifications(fakeBody, 'UT001')).toEqual(['WEAK']);

  const realBody =
    'function runIf(ok, cb) { if (!ok) return; cb(); } runIf(cond, () => { expect(actual).toBe(expected); });';
  expect(classifications(realBody, 'UT001')).toEqual(['WEAK']);
});

it('does not treat unlabeled break inside a nested switch as early exit for subsequent helper calls', () => {
  const body =
    'function run(mode, cb) { switch (mode) { case "a": work(); break; default: other(); break; } cb(); } run(mode, () => { expect(1).toBe(1); });';
  expect(classifications(body, 'UT002')).toEqual(['FAKE']);
});

it('does not treat expect.soft inside empty catch as FAKE for UT008 or E2E006', () => {
  expect(
    classifications(
      'try { expect.soft(actual).toBe(expected); } catch {}',
      'UT008',
    ),
  ).toEqual(['WEAK']);

  expect(
    classifications(
      "try { await expect.soft(page.getByText('Done')).toBeVisible(); } catch {}",
      'E2E006',
      { framework: 'playwright', type: 'e2e' },
    ),
  ).toEqual(['WEAK']);
});

it('flags E2E006 FAKE when an empty catch swallows an ordinary expect assertion in an E2E test', () => {
  expect(
    classifications(
      "const title = await page.title(); try { expect(title).toBe('Dashboard'); } catch {}",
      'E2E006',
      { framework: 'playwright', type: 'e2e' },
    ),
  ).toEqual(['FAKE']);
});

it('does not flag UT011 for negated node:assert or non-equality comparisons', () => {
  expect(
    classifications('assert.notStrictEqual(nextId(), nextId());', 'UT011', {
      framework: 'node-test',
      nativeAssertionBindings: [{ localName: 'assert', kind: 'namespace' }],
    }),
  ).toEqual([]);

  expect(
    classifications('expect(nextId()).toBeLessThan(nextId());', 'UT011'),
  ).toEqual([]);
});

it('does not flag API001 when a test also has other node:assert assertions', () => {
  const body =
    "const response = await fetch('/items'); assert.strictEqual(response.status, 201); assert.ok(response.headers.get('location'), 'Location required');";
  expect(
    classifications(body, 'API001', {
      framework: 'node-test',
      type: 'api',
      nativeAssertionBindings: [{ localName: 'assert', kind: 'namespace' }],
    }),
  ).toEqual([]);
});

it('does not flag E2E005 for Playwright text/role/data-testid selector engines with spaces or #', () => {
  expect(
    classifications(
      "await page.locator('text=Sign in').click(); await page.locator('text=Order #123').click(); await expect(page.getByText('Done')).toBeVisible();",
      'E2E005',
      { framework: 'playwright', type: 'e2e' },
    ),
  ).toEqual([]);
});

it.each([
  'await expect(fetchValue());',
  'await expect.poll(() => getStatus());',
  'expect(result).not;',
  'await expect(promise).resolves;',
])('flags UT012 FAKE for awaited or modifier-only bare expect: %s', (body) => {
  expect(classifications(body, 'UT012')).toEqual(['FAKE']);
});

it('flags E2E009 for unawaited actions on const Locator variables', () => {
  expect(
    classifications(
      "const submitButton = page.getByRole('button', { name: 'Submit' }); submitButton.click(); await expect(page.getByText('Saved')).toBeVisible();",
      'E2E009',
      { framework: 'playwright', type: 'e2e' },
    ),
  ).toEqual(['WEAK']);
});

it('flags E2E008 for unawaited .resolves/.rejects assertions and E2E007 for conditional ordinary expect in E2E tests', () => {
  expect(
    classifications(
      "expect(page.title()).resolves.toBe('Dashboard');",
      'E2E008',
      { framework: 'playwright', type: 'e2e' },
    ),
  ).toEqual(['FAKE']);

  expect(
    classifications(
      "const title = await page.title(); if (ready) { expect(title).toBe('Dashboard'); }",
      'E2E007',
      { framework: 'playwright', type: 'e2e' },
    ),
  ).toEqual(['WEAK']);
});

it.each([
  'function invoke(cb) { return; cb(); }',
  'function invoke(cb) { throw new Error("stop"); cb(); }',
  'function invoke(cb) { if (false) cb(); }',
  'function invoke(cb) { while (false) cb(); }',
  'function invoke(cb) { switch (mode) { case "a": break; cb(); } }',
  'function invoke(cb) { switch (mode) { default: return; cb(); } }',
])('does not follow an unreachable helper callback: %s', (helper) => {
  const body = `${helper} invoke(() => { expect(1).toBe(1); });`;
  expect(classifications(body, 'UT002')).not.toContain('FAKE');
  expect(classifications(body, 'UT001')).toEqual(['FAKE']);
});

it.each([
  'function invoke(cb) { cb = () => {}; cb(); }',
  'function invoke(cb) { ({ cb } = replacement); cb(); }',
  'function invoke(cb) { if (replace) cb = other; cb(); }',
  'const invoke = cb => (cb = () => {}, cb());',
  'const invoke = cb => (({ cb } = replacement), cb());',
  'function invoke(cb, unused = (cb = () => {})) { cb(); }',
  'const invoke = (cb, unused = (cb = () => {})) => cb();',
  'function invoke(cb, unused = ({ cb } = replacement)) { cb(); }',
])('keeps a rewritten helper callback uncertain: %s', (helper) => {
  const body = `${helper} invoke(() => { expect(1).toBe(1); });`;
  expect(classifications(body, 'UT002')).not.toContain('FAKE');
  expect(classifications(body, 'UT001')).toEqual(['WEAK']);
});

it.each([
  'function invoke(cb) { cb(); cb = other; }',
  'function invoke(cb) { { let cb; cb = other; } cb(); }',
  'const invoke = cb => (cb(), cb = other);',
  'const invoke = cb => cb();',
  'function invoke(cb, unused = 1) { cb(); }',
  'function invoke(cb = other) { cb(); }',
])('preserves a helper callback before unrelated writes: %s', (helper) => {
  expect(
    classifications(`${helper} invoke(() => { expect(1).toBe(1); });`, 'UT002'),
  ).toEqual(['FAKE']);
});

it.each([
  ['expect(1).toBe(1);', 'UT002', ['FAKE']],
  ['expect(1).toBeGreaterThan(1);', 'UT002', []],
  ['expect(1).not.toBe(1);', 'UT002', []],
  ['expect(value).toEqual(value);', 'UT003', ['FAKE']],
  ['expect(value).toBeGreaterThan(value);', 'UT003', []],
  ['expect(value).not.toEqual(value);', 'UT003', []],
  ['expect(read()).toEqual(read());', 'UT003', ['WEAK']],
] as const)('checks equality evidence for %s', (body, ruleId, expected) => {
  expect(classifications(body, ruleId)).toEqual(expected);
});

it.each([
  ['assert.strictEqual(3, 3);', ['FAKE']],
  ['assert.notStrictEqual(3, 3);', []],
  ["assert.match('x', 'x');", []],
] as const)('checks native comparison evidence for %s', (body, expected) => {
  expect(
    classifications(body, 'UT002', {
      framework: 'node-test',
      nativeAssertionBindings: [{ localName: 'assert', kind: 'namespace' }],
    }),
  ).toEqual(expected);
});

it.each([
  ['expect(value);', ['FAKE']],
  ['(expect(value)).toBe(expected);', []],
  ['const assertion = expect(value); assertion.toBe(expected);', []],
  ['return expect(value);', []],
  ['consume(expect(value));', []],
] as const)(
  'only flags discarded expect factories for %s',
  (body, expected) => {
    expect(classifications(body, 'UT012')).toEqual(expected);
  },
);

it.each([
  ['try { expect(value).toBe(expected); } catch {}', ['FAKE']],
  ['try { if (false) expect(value).toBe(expected); } catch {}', ['WEAK']],
  ['try { return; expect(value).toBe(expected); } catch {}', ['WEAK']],
  ['try { await expect(value).resolves.toBe(expected); } catch {}', ['FAKE']],
  ['try { expect(value).resolves.toBe(expected); } catch {}', ['WEAK']],
  [
    'try { expect(value).toBe(expected); } catch {} finally { throw error; }',
    ['WEAK'],
  ],
  [
    'try { expect(value).toBe(expected); } catch {} finally { if (failed) throw error; }',
    ['WEAK'],
  ],
  [
    'try { try { expect(value).toBe(expected); } catch {} } catch {}',
    ['FAKE', 'WEAK'],
  ],
] as const)('checks catch reachability for %s', (body, expected) => {
  expect(classifications(body, 'UT008').sort()).toEqual([...expected].sort());
});

it('does not count an unreachable matcher against a zero assertion guard', () => {
  expect(
    classifications(
      'expect.assertions(0); if (false) expect(value).toBe(expected);',
      'UT013',
    ),
  ).toEqual([]);
});

it('does not treat a replaced console method as logging', () => {
  expect(
    classifications(
      'console.error = e => { throw e; }; try { expect(value).toBe(expected); } catch (e) { console.error(e); }',
      'UT008',
    ),
  ).toEqual([]);
});

it.each([
  ['if (false) expect(1).toBe(1);', 'UT002'],
  ['return; expect(value).toEqual(value);', 'UT003'],
  ['function verify() { expect(1).toBe(1); } if (false) verify();', 'UT002'],
  ['false && expect(value);', 'UT012'],
  ['if (false) expect(page).toBeVisible();', 'E2E008'],
])('ignores statically unreachable evidence in %s', (body, ruleId) => {
  const options = ruleId.startsWith('E2E')
    ? { framework: 'playwright' as const, type: 'e2e' as const }
    : {};
  expect(classifications(body, ruleId, options)).not.toContain('FAKE');
});

it('reports a unit test whose only assertion is unreachable', () => {
  expect(
    classifications('if (false) expect(value).toBe(expected);', 'UT001'),
  ).toContain('FAKE');
});

it.each([
  'if (condition) expect.assertions(0); else expect(value).toBe(expected);',
  'expect.assertions(0); if (condition) expect(value).toBe(expected);',
  'expect.assertions(0); assert.strictEqual(value, expected);',
])(
  'requires an unconditional framework matcher for the zero guard in %s',
  (body) => {
    expect(
      classifications(body, 'UT013', {
        nativeAssertionBindings: [{ localName: 'assert', kind: 'namespace' }],
      }),
    ).toEqual([]);
  },
);

it.each([
  ['try { await expect(page).toBeVisible(); } catch {}', ['FAKE']],
  ['try { expect(page).toBeVisible(); } catch {}', ['WEAK']],
  ['try { if (false) await expect(page).toBeVisible(); } catch {}', []],
  [
    'try { await expect(page).toBeVisible(); } catch {} finally { throw error; }',
    ['WEAK'],
  ],
  [
    'try { await expect(page).toBeVisible(); } catch {} finally { if (failed) throw error; }',
    ['WEAK'],
  ],
] as const)('checks Playwright catch reachability for %s', (body, expected) => {
  expect(
    classifications(body, 'E2E006', { framework: 'playwright', type: 'e2e' }),
  ).toEqual(expected);
});
