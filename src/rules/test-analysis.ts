import type * as ts from 'typescript';
import type { TestCase } from '../core/types.js';
import {
  visitExecutableNodes,
  type ExecutableTraversal,
  type ExecutableTraversalOptions,
} from './ast-traversal.js';
import {
  assertions,
  expectCalls,
  nativeAssertionCalls,
  sourceFileFor,
  type Assertion,
} from './utils.js';

export function analyzeTest(testCase: TestCase) {
  const sourceFile = sourceFileFor(testCase);
  const framework = testCase.framework;
  const bindings = testCase.nativeAssertionBindings;
  const expectBindings = testCase.expectBindings;
  const callbackStart = testCase.analysisContext?.callbackStart;
  const traversals = new Map<
    ts.Node,
    {
      options: ExecutableTraversalOptions;
      nodes: ts.Node[];
      uncertain: ts.Node[];
    }[]
  >();
  const visit: ExecutableTraversal = (root, predicate, options = {}) => {
    let entries = traversals.get(root);
    if (!entries) traversals.set(root, (entries = []));
    let entry = entries.find(
      (candidate) =>
        candidate.options.framework === options.framework &&
        candidate.options.rootCallbackStart === options.rootCallbackStart &&
        candidate.options.expectBindings === options.expectBindings,
    );
    if (!entry) {
      const nodes: ts.Node[] = [];
      const uncertain = visitExecutableNodes(
        root,
        (node) => nodes.push(node),
        options,
      );
      entry = { options, nodes, uncertain };
      entries.push(entry);
    }
    for (const node of entry.nodes) predicate(node);
    return entry.uncertain;
  };

  let cachedAssertions: Assertion[] | undefined;
  let cachedExpectCalls: ts.CallExpression[] | undefined;
  let cachedNativeCalls: ts.CallExpression[] | undefined;
  const getAssertions = () =>
    (cachedAssertions ??= assertions(
      sourceFile,
      framework,
      bindings,
      expectBindings,
      callbackStart,
      visit,
    ));
  const getExpectCalls = () =>
    (cachedExpectCalls ??= expectCalls(
      sourceFile,
      expectBindings,
      framework,
      callbackStart,
      visit,
    ));
  const getNativeCalls = () =>
    (cachedNativeCalls ??= nativeAssertionCalls(
      sourceFile,
      framework,
      bindings,
      callbackStart,
      visit,
    ));
  const hasCompleteAssertions = () => {
    const count = getExpectCalls().length + getNativeCalls().length;
    return count > 0 && count === getAssertions().length;
  };

  return {
    sourceFile,
    visit,
    get assertions() {
      return getAssertions();
    },
    get expectCalls() {
      return getExpectCalls();
    },
    get nativeCalls() {
      return getNativeCalls();
    },
    hasCompleteAssertions,
    hasOnlyMatchers(names: readonly string[]) {
      return (
        hasCompleteAssertions() &&
        getAssertions().every((item) => names.includes(item.matcherName))
      );
    },
    hasOnlyZeroArgumentMatchers(
      names: readonly string[],
      actualMatches: (actual: ts.Expression) => boolean = () => true,
    ) {
      return (
        hasCompleteAssertions() &&
        getAssertions().every(
          (item) =>
            !item.isNegated &&
            names.includes(item.matcherName) &&
            (['assert', 'ok'].includes(item.matcherName)
              ? item.matcher.arguments.length === 1
              : item.matcher.arguments.length === 0) &&
            actualMatches(item.actual),
        )
      );
    },
  };
}

export type TestAnalysis = ReturnType<typeof analyzeTest>;
