export const workloadKinds = Object.freeze([
  'single-file',
  'multi-file',
  'helper-chain',
  'complex-matcher',
]);

export function buildWorkload(kind, callbacks) {
  if (
    !workloadKinds.includes(kind) ||
    !Number.isSafeInteger(callbacks) ||
    callbacks < 1
  ) {
    throw new RangeError(
      'Expected a supported workload and a positive callback count.',
    );
  }
  const fileCount = kind === 'multi-file' ? Math.min(10, callbacks) : 1;
  const files = Array.from({ length: fileCount }, (_, index) => ({
    path: `part-${index}.test.ts`,
    lines: ["import { test, expect } from 'vitest';"],
  }));
  if (kind === 'helper-chain') {
    files[0].lines.push(
      'function first() { second(); }',
      'function second() { third(); }',
      'function third() { expect(actual).toEqual(expected); }',
    );
  }
  for (let index = 0; index < callbacks; index++) {
    const body =
      kind === 'helper-chain'
        ? 'first();'
        : kind === 'complex-matcher'
          ? `expect(build({ item: ${index}, values: [1, 2] })).toEqual(build({ item: ${index}, values: [1, 2] }));`
          : `expect(result${index}).toEqual(expected${index});`;
    files[index % fileCount].lines.push(
      `test('case-${index}', () => { ${body} });`,
    );
  }
  return files.map(({ path, lines }) => ({
    path,
    source: lines.join('\n') + '\n',
  }));
}
