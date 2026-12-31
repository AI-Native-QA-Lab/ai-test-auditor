# Rule Boundary

The GitHub Actions reference workflow uses `base-ref` to select changed source and may render an advisory result, but it never creates a PR comment or execution evidence.

This Skill mirrors the current CLI scope. It can cite all 31 catalog IDs: UT001–UT004, UT008, UT011–UT015, API001–API010, E2E001–E2E010, and PARSER001, only when their documented syntax is present. Read the repository [rule catalog](../../docs/rules.md) for triggers and exclusions.

The v1.2 additions remain source-only and bounded: request echoes, metadata-only API checks, empty results, unstable selectors, swallowed Playwright errors, conditional assertions, direct unawaited matchers, unawaited page actions (including an action promise assigned to a local with no read reference), and empty UI values are not runtime conclusions. For UT003, fresh array/object/function/class/RegExp/JSX identities are context-dependent and remain `WEAK`. `ata benchmark` compares versioned fixture `expectedFindings` and `nonTriggers`; benchmark conformance is not execution evidence.

API010 requires a reachable awaited supported request on a Playwright request fixture or a statically bound axios client in the associated try block, with an empty or console-only catch. Exclude shadowed receivers, replaced methods, overriding finally blocks and unawaited or returned promises.

UT002 and UT003 require positive equality comparisons. UT012 reports directly discarded expect factories, and UT013 requires a direct zero-count guard and framework matcher in the same callback. Conditional matchers and native Node assertions do not establish the count contradiction.

For UT001/E2E001, assertions inside opaque callbacks or conditionally invoked local-helper callbacks, and calls to imported assertion-like helpers, are uncertain evidence and should be `WEAK`, not `FAKE`. This includes function-valued properties and methods directly on an object literal passed to an opaque call. Imported helper implementations are not inspected. A callback passed to a same-file helper is followed only when the helper directly invokes its matching simple parameter. Node `assert` bindings from `node:assert` and `node:assert/strict` count in Jest, Vitest, and Node `node:test` callbacks. UT008 is `FAKE` only when a reachable assertion failure can reach the associated catch. Asynchronous matchers must be directly awaited. Intervening catches and visible abrupt control flow in finally leave the result `WEAK` because the error may be expected or may propagate differently. The CLI follows imported default/namespace `fast-check` bindings only for `fc.assert(fc.property(..., callback))` when a positive run count is statically established. Same-file helpers declared in an enclosing suite count only when the current test directly calls them; sibling test callbacks remain isolated.

| Classification  | Use only when                                                                                                                                                       |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FAKE`          | A documented deterministic false-confidence syntax pattern is visible.                                                                                              |
| `WEAK`          | A documented limited-assertion, fixed-wait, or repeated potentially side-effectful evaluation pattern is visible, such as repeated calls or property/element reads. |
| Review question | More application context, expected behavior, or runtime evidence is needed.                                                                                         |
| `UNASSESSED`    | No documented deterministic rule visibly applies.                                                                                                                   |

Do not report `INVALID` for import, fixture, dependency, syntax, or runtime failures unless separately supplied parser/execution evidence exists. The current CLI does not generate that evidence.

An optional version `1` policy (`id`, `mode: "advisory"`, and optional unique `disabledRuleIds`) is input to the source-only audit. It only presents disabled/active selection counts; it never executes test, model, or mutation commands, removes a finding, changes static classifications or exit semantics, becomes a CI gate, or makes a release decision.

An optional version `1` baseline records unique finding identities (`ruleId`, root-relative POSIX `filePath`, `line`, `classification`, and `severity`). Historical/new counts are advisory identity evidence only: historical findings are neither accepted nor waived and cannot change findings, classifications, scores, policy counts, or exit semantics.

An explicit gate policy uses `mode: "gate"` with `blockOn: ["FAKE"]`. The FAKE-only gate consumes a strict static snapshot, never executes source, and never blocks on WEAK.
