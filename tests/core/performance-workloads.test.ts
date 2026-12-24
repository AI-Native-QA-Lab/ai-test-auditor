import { expect, it } from 'vitest';
import {
  buildWorkload,
  workloadKinds,
} from '../../benchmarks/performance/workloads.mjs';

it.each(workloadKinds)(
  'generates %s with the requested callback count',
  (kind) => {
    const files = buildWorkload(kind, 23);
    const source = files.map((file) => file.source).join('\n');
    expect(source.match(/\btest\('/g)).toHaveLength(23);
    expect(new Set(files.map((file) => file.path)).size).toBe(files.length);
    expect(files.length).toBe(kind === 'multi-file' ? 10 : 1);
    expect(buildWorkload(kind, 23)).toEqual(files);
  },
);

it('rejects invalid workload sizes and kinds', () => {
  expect(() => buildWorkload('single-file', 0)).toThrow(RangeError);
  expect(() => buildWorkload('single-file', 1.5)).toThrow(RangeError);
  expect(() => buildWorkload('unknown', 1)).toThrow(RangeError);
});
