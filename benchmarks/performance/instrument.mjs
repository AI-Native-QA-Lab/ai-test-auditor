export function instrumentJavaScript(source, relativePath) {
  let result = source.replaceAll(
    'ts.createSourceFile(',
    'globalThis.__ataPerformance.createSourceFile(ts, ',
  );
  if (relativePath !== 'rules/ast-traversal.js') return result;

  const entry = /export function visitExecutableNodes\([^)]*\)\s*\{/;
  const node = /function visit\(node\)\s*\{/;
  const start = result.search(entry);
  if (start < 0 || !node.test(result.slice(start))) {
    throw new Error('Compiled traversal landmarks were not found.');
  }
  const prefix = result.slice(0, start);
  const traversal = result
    .slice(start)
    .replace(
      entry,
      (match) => `${match} globalThis.__ataPerformance.traversals++;`,
    )
    .replace(
      node,
      (match) => `${match} globalThis.__ataPerformance.visitedNodes++;`,
    );
  return prefix + traversal;
}
