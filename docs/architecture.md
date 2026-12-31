<div align="right"><strong>English</strong> · <a href="./zh/architecture.md">简体中文</a></div>

# Architecture

## Design constraints

- Source is parsed but never executed.
- Framework detection/extraction is separate from rule evaluation.
- Findings are immutable data with a public JSON shape.
- Future semantic, mutation, diff, and CI adapters must not silently alter deterministic output.

## Runtime flow

```mermaid
flowchart LR
  Input[Test file or directory] --> Selection[Optional changed-file selection]
  Selection --> Scanner[Scanner]
  Scanner --> Extractor[TypeScript AST extractor]
  Extractor --> Cases[TestCase records]
  Cases --> Rules[Deterministic rule engine]
  Rules --> Findings[Finding records]
  Findings --> Audit[Classification and scoring]
  Audit --> Text[Text reporter]
  Audit --> Json[JSON reporter]
  Mutation[Versioned mutation report] --> MutationAdapter[Mutation evidence adapter]
  MutationAdapter --> Text
  MutationAdapter --> Json
  Policy[Versioned advisory policy] --> PolicyAdapter[Policy evaluator]
  Findings --> PolicyAdapter
  PolicyAdapter --> Text
  PolicyAdapter --> Json
  Text --> CLI[ata review]
  Json --> CLI
  Source[(Reviewed source)] -. never executed .-> Extractor
```

## Components

| Component | Responsibility | Boundary |
| --- | --- |
| `scanner` | Finds supported test filenames and skips generated/dependency directories. | Does not parse or execute source. |
| `extractor` | Uses TypeScript AST to extract framework test registrations and source locations. | No module resolution or callback execution. |
| `callback-resolution` | Resolves same-file function declarations and variables initialized directly with a function when passed as test callbacks. | Rejects imports, arbitrary aliases, shadowed bindings, and bindings with statically visible writes. |
| `scope-analysis` | Filters statically visible shadowing in blocks and namespaces, reassignment, destructuring writes, and source-file `var` bindings. | Does not build a TypeScript type or symbol graph. |
| `rules/ast-traversal` | Visits each registered callback and follows statically reachable functions. | Skips uncalled nested functions and records opaque callbacks as uncertain. |
| `rules/callback-execution` | Recognizes bounded Promise, Array-literal, polling, Playwright `toPass`, and `fast-check` callbacks. | Leaves uncertain execution unverified. |
| `rules/local-helper-reachability` | Tracks same-scope helper calls, shadowing, writes, and local reachability. | Does not follow calls through arbitrary imports or aliases. |
| `rules/test-analysis` | Shares traversal, matcher and native assertion facts within one test evaluation. | Keeps separate traversal options and releases the cache after evaluation. |
| `rules/*` | Produces deterministic findings from a single `TestCase`. | Does not infer product intent. |
| `audit` | Aggregates rules, per-test classifications, FTR, and score. | Does not generate `STRONG`. |
| `changed-files` | Selects current changed test files from a verified local commit. | Does not fetch, execute source, or infer test relevance. |
| `mutation` | Validates an opt-in versioned mutation artifact and derives threshold status. | Does not run a mutation command or change static audit semantics. |
| `policy` | Validates an opt-in advisory policy and counts findings selected by its disabled rule IDs. | Does not remove findings, change classifications/summary/exit semantics, create a CI gate, or make a release decision. |
| `baseline` | Validates an opt-in versioned baseline and counts current findings whose stable identities are historical. | Does not accept, remove, change, or suppress findings, scores, policy counts, or exit semantics. |
| `decision` | Validates a versioned static snapshot and projects an advisory decision. | Does not execute source, consume semantic/mutation evidence, create a CI gate, or alter `review`. |
| `gate-policy` | Validates an explicit `mode: "gate"` and `blockOn: ["FAKE"]` policy. | Does not alter advisory policy behavior. |
| `gate` | Produces a compact `GateResult` from a validated static snapshot. | FAKE-only gate; WEAK never blocks. |
| `reporters` | Renders a human-readable text projection or the full structured JSON result. | Does not add findings. |
| `cli` | Parses the command, validates input, renders output, chooses documented exit code. | Does not impose a release policy beyond exit semantics. |

`ata benchmark` reads a `BenchmarkManifest` with version `1` or `2` source-only contracts. The runner resolves relative fixtures, uses the shared static audit pipeline and compares rules, classifications and non-triggers. Version 2 also checks test owners and optional evidence offsets, and rejects sources outside the root. The `--locale` option accepts `en` and `zh-CN` for localized text and HTML labels. See [benchmark ownership](./benchmark-ownership.md). Explicit `*.fixture.ts` files support parser cases outside ordinary discovery.

`--policy <path>` supplies an advisory policy to the source-only audit. Invalid policy input exits `2`. The policy evaluator only reports disabled/active selection counts; it cannot remove findings, create a CI gate, or make a release decision.

`ata decision <envelope>` is an advisory decision adapter with valid exit code `0`; malformed envelopes exit `2` and produce no partial decision output. For v1, each non-parser finding must fall within exactly one test record's file and source line range. Zero or multiple matches fail closed with exit code `2`.

`audit-reference.yml` projects changed-since audit JSON onto the strict `DecisionEnvelope` allowlist before invoking `decision`; audit-only metadata is not passed through.

<a name="extraction-scope"></a>

## Extraction scope

Path-based review tracks an optional `scope` object and presents its counts in text. Version 1 review JSON keeps its existing shape; JSON includes `scope` only when the opt-in schema version 2 is selected. The scope object has version `1`.

| Field                                             | Unit and meaning                                                                                                                                                                |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `discoveredFiles`                                 | Supported test files found before changed-file and configuration filters. Ignored directories are outside discovery.                                                            |
| `selectedFiles` / `filteredFiles`                 | Files retained / removed by those filters. Their sum equals `discoveredFiles`.                                                                                                  |
| `parseAttempts`                                   | Selected files passed to the parser. A successful report has one attempt per selected file.                                                                                     |
| `candidateRegistrations`                          | Recognized test registration call sites visited by the extractor, including calls with unresolved callbacks. Registration factories and unknown wrappers are excluded.          |
| `extractedCallbacks` / `unsupportedRegistrations` | Extracted callbacks and recognized registrations without a supported name or callback. Their sum equals `candidateRegistrations`. Repeated registration sites count separately. |
| `parserDiagnostics`                               | Syntax diagnostic messages, which can exceed the number of files.                                                                                                               |

These are static counts. Parameterized runner instances are not expanded or counted. A file with syntax diagnostics can still contain extracted callbacks. Scope does not alter findings, scores, exit codes, or gate input. Programmatic `auditTestCases` has no file-discovery scope. Strict decision envelopes retain their existing allowlist, so consumers must project review JSON onto that allowlist. Version 2 JSON consumers may read the additive `scope` field.

## Data contracts

The [Node registration reader](../src/core/node-test-registration.ts) recognizes callback-only, explicit-name and statically identifiable options forms for files detected as `node:test`. An empty or omitted name uses the callback name when available and otherwise `<anonymous>`. Unresolved callbacks and arbitrary wrappers remain outside the extraction boundary.

`TestCase` preserves test name, file, framework, type, start line, callback source, and body; internal analysis context also retains the full source file and callback start, then strips that context from public audit output. Interpolated test and suite labels are retained in source form, and each registration call site is extracted once without evaluating loop values. The extractor accepts unshadowed global `test`/`it` calls and statically imported test aliases from supported framework modules, including framework-specific `.skip`, `.only`, `.concurrent`, `.failing` / `.fails`, Playwright `.fail` / `.fixme`, `.each`, `.skipIf`, and `.runIf` registration forms. Callback resolution accepts same-file function declarations and variables initialized directly with a function; it rejects imported functions, arbitrary aliases, shadowed names, and bindings with a statically visible write. It does not follow arbitrary test wrappers. The extractor may also carry statically recognized matcher bindings: named `expect` imports from `@jest/globals`, `vitest`, or `@playwright/test`, and literal CommonJS destructuring aliases from `@jest/globals`, `vitest`, or `@playwright/test`. Matcher analysis handles `.not`, `.resolves`, and `.rejects` chains, plus Vitest/Playwright `expect.soft` and `expect.poll`; only expression-bodied or single-return polling results are unwrapped. Rule traversal follows `expect.poll` and Playwright `expect(callback).toPass()` callbacks, callbacks for selected methods on direct Array literals when an invocation is guaranteed, default/namespace `fast-check` property callbacks in `fc.assert(fc.property(..., callback))` when a positive run count is statically established, and primitive `Promise.resolve` / `Promise.reject` callbacks only when their chain is awaited or returned from the test callback. Assertions found only inside opaque callbacks or conditionally invoked local-helper callbacks, plus calls to imported assertion-like helpers, downgrade UT001/E2E001 to `WEAK`; callbacks are not treated as executed and imported helper implementations are not inspected. It does not infer callback execution from `sort` / `toSorted`. Visible local shadowing and reassigned CommonJS aliases are excluded. Jest, Vitest, and Node test cases may also preserve statically declared `node:assert` value bindings from ESM imports or literal CommonJS `require()` calls, including the named `strict` export from `node:assert`. Comparison assertions and single-argument `assert` / `assert.ok` calls participate in existing Unit and API rules. Recognition excludes unbound names, statically visible shadowing or reassignment, and direct namespace-method replacement; it does not resolve modules or execute source. `Finding` preserves a stable ID, classification, severity, confidence, location, message, and remediation. An optional `MutationReport` preserves its engine label, recorded command, threshold and source, counts, score, and derived threshold status. An optional `PolicyEvaluation` preserves the advisory policy identity, disabled rule IDs, and disabled/active finding counts. `AuditResult` is the structured reporter input and JSON output. The opt-in v2 HTML path may receive an internal per-file source map for escaped excerpts. This map is never serialized to JSON.

Matcher bindings are internal rule-analysis metadata. `expectBindings` is omitted from `AuditResult` JSON and both `DecisionEnvelope` versions; `node:test` does not assume an unbound global `expect`. Namespace module blocks participate in lexical shadow checks. Promise-chain continuation tracking preserves a known settlement when the selected callback cannot run for that settlement, is omitted, returns a primitive literal, or is an empty `finally` handler. Same-scope helper chains are followed only when calls precede visible binding writes.

## Score model

`assessed = FAKE + WEAK + INVALID`; `FTR = fake / assessed × 100` when assessed is non-zero; `Trust Score = max(0, 100 - critical × 25 - warning × 10)`. This model counts findings, not test execution or defect-detection ability.

## Extensibility

Future work can add adapters for CI annotations behind distinct contracts. They must report their evidence source and must not upgrade an `UNASSESSED` deterministic result to `STRONG` without explicit, separately documented evidence.
