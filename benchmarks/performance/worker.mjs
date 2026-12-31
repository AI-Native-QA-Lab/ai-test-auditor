import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [distribution, input, mode] = process.argv.slice(2);
if (!distribution || !input || !['plain', 'instrumented'].includes(mode)) {
  throw new Error(
    'Expected a distribution path, input path and measurement mode.',
  );
}

const counts = {
  astCreations: 0,
  traversals: 0,
  visitedNodes: 0,
  createSourceFile(typescript, ...args) {
    this.astCreations++;
    return typescript.createSourceFile(...args);
  },
};
globalThis.__ataPerformance = counts;
const { auditPath } = await import(
  pathToFileURL(join(resolve(distribution), 'core/audit.js')).href
);
const start = performance.now();
const result = await auditPath(input, 'unit');
const elapsedMs = performance.now() - start;
const peakRssKiB = process.resourceUsage().maxRSS;
const normalized = JSON.stringify(result).replaceAll(
  resolve(input),
  '<workload>',
);
const digest = createHash('sha256').update(normalized).digest('hex');
process.stdout.write(
  JSON.stringify({
    elapsedMs: Number(elapsedMs.toFixed(2)),
    peakRssKiB,
    tests: result.tests.length,
    findings: result.findings.length,
    digest,
    counts:
      mode === 'instrumented'
        ? {
            astCreations: counts.astCreations,
            traversals: counts.traversals,
            visitedNodes: counts.visitedNodes,
          }
        : undefined,
  }),
);
