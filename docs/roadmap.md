<div align="right"><strong>English</strong> · <a href="./zh/roadmap.md">简体中文</a></div>

# Roadmap

## Current baseline

v1.2.1 is the current stable release. It is a deterministic, source-only audit of JavaScript and TypeScript test source, with an explicit opt-in `FAKE`-only policy gate; v1.2.1 also corrects the advisory GitHub Actions workflow exit semantics. A release number is not proof that every planned goal for that version was completed; a passing audit or gate is not proof that tests are strong.

## Delivered evolution

| Range       | Delivered outcome                                                                                                      |
| ----------- | ---------------------------------------------------------------------------------------------------------------------- |
| v0.1–v0.3   | AST extraction, deterministic rules, CLI reporting, and offline evidence contracts.                                    |
| v0.4–v0.5   | Mutation-evidence input, Unit/API/E2E rule expansion, and changed-file selection.                                      |
| v0.6–v0.9   | Advisory policy, baseline, decision projection, and a least-privilege GitHub Actions reference workflow.               |
| v1.0        | Explicit opt-in `FAKE`-only gate with stable `0`/`1`/`2` failure semantics.                                            |
| v1.1–v1.1.1 | Offline HTML report usability, localization, stable output paths, and framework-scoped static summaries.               |
| v1.2.0      | Static audit rule completion, versioned benchmark corpus, configuration hardening, and reproducible validation.        |
| v1.2.1      | Advisory GitHub Actions workflow exit semantics and CI contract correction; static findings remain non-blocking there. |

Completed-version rationale is available in the Chinese [History](./history/product-evolution.md).

## Roadmap and GitHub Project operating model

This document is the detailed planning source. The [AI Test Auditor Roadmap GitHub Project](https://github.com/users/naodeng/projects/3) is its execution view: every card links to one roadmap version and includes scope, non-goals, acceptance evidence, documentation updates, and validation commands. A Project card is not a delivery claim.

Use fields `Work type` (`Epic`, `Design`, `Implementation`, `Documentation`, `Validation`), `Roadmap version`, `Roadmap status` (`Backlog`, `Ready for design`, `In progress`, `Blocked`, `Done`), `Evidence status` (`Not started`, `Design approved`, `Validated`, `Blocked`), and `Risk` (`Low`, `Medium`, `High`). Do not move a card to `Done` without recorded validation evidence.

## v1.2 — Static audit enhancement, completion, and evidence quality

`v1.2.0` completes the unfinished v1.1 foundation work because `v1.1`/`v1.1.1` version numbers were already used. It enhances existing audits and report capabilities while remaining source-only: no runtime execution, network use, semantic inference, or `STRONG` conclusion from an unflagged test.

### Rule baseline to strengthen

| Audit type | Implemented rules today                       | v1.2 direction                                                                                                                                                      |
| ---------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit       | 10: `UT001`–`UT004`, `UT008`, `UT011`–`UT015` | Delivered conservative source patterns for bare expects, contradictory assertion counts, mock-only assertions, and snapshot-only assertions with negative controls. |
| API        | 10: `API001`–`API010`                         | Delivered bounded response metadata, request-echo, empty-result, and swallowed-request-error checks; context-dependent cases remain `WEAK`.                         |
| E2E        | 10: `E2E001`–`E2E010`                         | Delivered bounded selector, swallowed-error, conditional-assertion, await, page-action, and empty-result checks; context-dependent cases remain `WEAK`.             |
| Parser     | 1: `PARSER001`                                | Preserve its source-syntax-only meaning and its separation from runtime validity.                                                                                   |

The table is a current rule inventory, not a quality score or a promise of a fixed rule count. A new rule requires a reviewed design, focused RED/GREEN evidence, representative non-trigger cases, benchmark labels, rule catalog updates, and English/Chinese documentation in the same change.

The stable v1.2.1 benchmark manifest used version `1`. The local working tree has migrated to version `2` and retains v1 reading. The `ata benchmark` command, also exposed through `npm run benchmark`, compares exact finding/classification identities across 43 fixture groups from 10 Unit, 10 API, 10 E2E and one parser rule, including explicit non-triggers. All 31 catalog IDs and their declared outcomes have positive and negative fixture evidence. See [fixture evidence](./benchmark-coverage.md). Benchmark output is fixture conformance evidence only; it is not runtime quality, coverage, mutation, precision, recall, or release evidence.

### v1.2 Project cards

| Card                                            | Type                    | Scope and completion evidence                                                                                                                                                                                                                                                       |
| ----------------------------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `v1.2 / Rule inventory and public contract`     | Documentation           | Reconcile `Finding`, `Rule`, JSON output, CLI help, rule catalog, and bilingual Skill assets. Any schema/CLI compatibility change needs an explicit migration decision and regression coverage.                                                                                     |
| `v1.2 / Unit audit enhancement`                 | Design + Implementation | Select conservative Unit patterns after false-positive review; preserve `FAKE` for deterministic evidence and add focused positive/negative tests.                                                                                                                                  |
| `v1.2 / API audit enhancement`                  | Design + Implementation | Implement only statically visible API patterns with explicit exclusions; no claim that an endpoint, schema, or business state was executed or understood.                                                                                                                           |
| `v1.2 / E2E audit enhancement`                  | Design + Implementation | Implement conservative source patterns for selector stability, swallowed failures, and conditional assertions; preserve static boundaries and report accessibility.                                                                                                                 |
| `v1.2 / Benchmark contract and corpus`          | Design + Implementation | Version a fixture format containing source, expected findings, expected rule/classification, and explicit non-triggers. Label mismatch or unexpected findings must fail deterministically.                                                                                          |
| `v1.2 / Configuration and reporter enhancement` | Implementation          | Harden existing policy, baseline, mutation-report, output, locale, and changed-file inputs; improve offline report navigation, filtering, empty/error states, and source-only explanations without changing raw JSON/static semantics.                                              |
| `v1.2 / Reproducible validation`                | Validation              | Record RED/GREEN for material behavior changes and run the documented local gate plus the benchmark command. Report benchmark results as fixture conformance, not runtime quality, coverage, mutation score, precision, or recall unless a separate measurement design is approved. |

**Exit criteria:** the public contract and catalog agree with implementation; each touched rule has observed RED/GREEN and negative coverage; benchmark cases are versioned and reproducible; reports/configuration explain static boundaries; public English and Chinese documents are synchronized; `0`/`1`/`2` semantics and the `FAKE`-only gate remain unchanged.

## v1.2.2 and v1.3 improvement plan

The review identified the following work for execution. v1.2.2 addresses compatible safety and correctness fixes. v1.3 covers test ownership and static analysis hardening. Record focused RED/GREEN for behavior changes and review evidence for design and documentation tasks.

P0 covers correctness, data safety and gate reliability. P1 covers core analysis and validation improvements. P2 covers measured optimization and follow-up design. Dependencies refer to task IDs in this section.

Local implementation and validation cover TASK-001 through TASK-031. TASK-031's compatible v1 Decision/Gate fix is implemented: non-Parser findings must match exactly one test by source file and line range, and ambiguous matches return exit code `2` without changing the v1 Review JSON shape. On 2026-12-31, the maintainer recorded a revised release plan for TASK-031: skip a standalone v1.2.2 release and fold all v1.2.2 fixes directly into v1.3, where opt-in v2 test ownership (TASK-003) passes the full contract. TASK-011 and TASK-019 record the [rule applicability review and deferred inference decision](./rule-applicability.md). The [identity contract](./test-identity.md), [benchmark contract](./benchmark-ownership.md) and [report prototype](./visual-report-baseline.md) received approval. PR #19 code commit `17b43c7` passed [CI run 70](https://github.com/AI-Native-QA-Lab/ai-test-auditor/actions/runs/51536823437), [Audit Reference run 12](https://github.com/AI-Native-QA-Lab/ai-test-auditor/actions/runs/51536823429) and [Audit Gate Reference run 11](https://github.com/AI-Native-QA-Lab/ai-test-auditor/actions/runs/51536823438) on Node.js 20. Documentation follow-up commit `85203fc` also passed [CI run 72](https://github.com/AI-Native-QA-Lab/ai-test-auditor/actions/runs/51538835785), [Audit Reference run 13](https://github.com/AI-Native-QA-Lab/ai-test-auditor/actions/runs/51538835796) and [Audit Gate Reference run 12](https://github.com/AI-Native-QA-Lab/ai-test-auditor/actions/runs/51538835736). TASK-030 version acceptance is closed locally for v1.3 readiness; the changes remain in an open PR and are not yet released.

### Review findings and direction

- [Snapshot validation](../src/core/decision.ts) associates findings by file and line. Same-line tests and shared helpers can break the decision and gate chain. TASK-002, TASK-031 and TASK-003 cover the contract, compatible correction and migration.
- The review found that [report writing](../src/cli.ts) could replace an input file. TASK-006 and TASK-007 now protect inputs and isolate temporary writes locally.
- The review found that [API010](../src/rules/api.ts) could mistake an ordinary object named `request` for an API client. The local change narrows receiver and await evidence.
- Rule outcomes could differ from the catalog, and snapshot validation accepted invalid combinations. TASK-012 and TASK-005 now define and validate legal outcomes locally.
- Automatic selection does not infer the API domain. TASK-011 and TASK-019 document applicability and defer automatic inference pending stronger evidence and an approved design.
- Repeated parsing in [rule utilities](../src/rules/utils.ts) grows costly with many tests per file. Reuse the parsed file and bounded test facts after measuring the baseline.
- FTR uses assessed audit items, including parser diagnostics, as its denominator. Trust Score counts findings. TASK-026 explains both in reports while preserving their formulas.
- The benchmark has positive and negative fixture evidence for all 31 catalog IDs. Opt-in v2 ownership passes the review-to-decision/gate chain. For v1, missing or multiple file/line matches are rejected; the identical-snapshot shared-helper case remains unrepresentable in v1, so standalone v1.2.2 is folded into v1.3.

### Review baseline and evidence limits

The supplied review used `main` at `25566e3`, version v1.2.1. The existing layers move from file scanning and selection through AST extraction, rule evaluation and classification to reports, decision and gate. Preserve the offline source analysis and module boundaries while fixing reproduced contract defects. See the [architecture document](./architecture.md).

| Original review check | Result and scope                                                                                                                                                     |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Local validation      | PASS · Node.js 26, 23 test files and 385 tests, lint, types, formatting, build and 12 benchmark groups. Review returned the expected 1 for fixtures containing FAKE. |
| Defect reproductions  | FAIL · Same-line and external-helper ownership, invalid UT002 + STRONG validation, API010 ordinary-object false positives, and report overwriting input.             |
| Other environments    | NOT_RUN · The original review did not independently run Node.js 20 or remote GitHub CI.                                                                              |

These are the original review results. Subsequent tasks must record their own reproduction and validation evidence.

The intended v1.3 flow keeps analysis source-only and preserves the explicit `FAKE`-only gate.

```mermaid
flowchart LR
  Source[Source file] --> File[Parsed file context]
  File --> Facts[Per-test static facts]
  Facts --> Rules[Applicable rules]
  Rules --> Findings[Findings with test identity]
  Findings --> Summary[Classification and summary]
  Summary --> Reports[Reports]
  Summary --> Decision[Decision and gate]
```

v1.2.2 acceptance covers safe output, bounded API010 evidence and consistent rule and summary validation. v1.3 acceptance covers approved ownership migration, measured analysis reuse, discovery diagnostics and benchmark and CLI regression evidence. External adapters and scoring formula changes remain outside these versions.

v1.2.2 preserves the public Review JSON shape and documented exit-code meanings. Its Decision/Gate validator rejects v1 findings whose file and line match zero or multiple tests. This prevents ambiguous envelopes from being accepted but cannot recover helper ownership from identical v1 snapshots, so the full contract still requires an approved exception or revised release plan. TASK-003 completes the v1.3 identity work. The v1.3 identity and benchmark formats received independent approval with a migration policy. Automatic domain inference and baseline fingerprints remain design reviews until approved. Future adapters retain the v1.5+ approval boundary.

### Work areas and epic acceptance

| Epic                               | Milestone     | Priority / risk | Tasks                                                                                                      | External prerequisites                                                                                                                                                                                                                                                             |
| ---------------------------------- | ------------- | --------------- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E1 · Audit contract and gate       | v1.2.2 / v1.3 | P0 / High       | [001](#task-001), [002](#task-002), [003](#task-003), [004](#task-004), [005](#task-005), [031](#task-031) | [TASK-012](#task-012)                                                                                                                                                                                                                                                              |
| E2 · CLI file safety               | v1.2.2        | P0 / High       | [006](#task-006), [007](#task-007), [008](#task-008)                                                       | None                                                                                                                                                                                                                                                                               |
| E3 · Rule contracts and accuracy   | v1.2.2 / v1.3 | P0 / High       | [009](#task-009), [010](#task-010), [011](#task-011), [012](#task-012)                                     | None                                                                                                                                                                                                                                                                               |
| E4 · AST reuse and performance     | v1.3          | P1 / Medium     | [013](#task-013), [014](#task-014), [015](#task-015), [016](#task-016), [017](#task-017)                   | None                                                                                                                                                                                                                                                                               |
| E5 · Test discovery and scope      | v1.3          | P1 / Medium     | [018](#task-018), [019](#task-019), [020](#task-020)                                                       | [TASK-011](#task-011)                                                                                                                                                                                                                                                              |
| E6 · Benchmark and CLI validation  | v1.3          | P1 / Medium     | [021](#task-021), [022](#task-022), [023](#task-023), [024](#task-024), [025](#task-025)                   | [TASK-001](#task-001), [TASK-003](#task-003), [TASK-005](#task-005), [TASK-009](#task-009), [TASK-010](#task-010), [TASK-012](#task-012)                                                                                                                                           |
| E7 · Report and baseline usability | v1.3          | P1 / Medium     | [026](#task-026), [027](#task-027), [028](#task-028)                                                       | [TASK-003](#task-003), [TASK-004](#task-004), [TASK-020](#task-020)                                                                                                                                                                                                                |
| E8 · Documentation and delivery    | v1.3          | P1 / Medium     | [029](#task-029), [030](#task-030)                                                                         | [TASK-008](#task-008), [TASK-011](#task-011), [TASK-016](#task-016), [TASK-017](#task-017), [TASK-019](#task-019), [TASK-020](#task-020), [TASK-023](#task-023), [TASK-024](#task-024), [TASK-025](#task-025), [TASK-026](#task-026), [TASK-027](#task-027), [TASK-028](#task-028) |

- **E1** · Audit, decision and gate agree on ownership and valid summaries. Primary paths `src/core/audit.ts, src/core/decision.ts, src/core/gate.ts`.
- **E2** · Input files survive collisions and failed writes. Primary paths `src/cli.ts, src/core/scanner.ts`.
- **E3** · Legal outcomes and conservative evidence are documented and tested. Primary paths `src/rules/, docs/rules.md`.
- **E4** · Measured reuse preserves findings and scope boundaries. Primary paths `src/core/extractor.ts, src/rules/ast-traversal.ts`.
- **E5** · Supported registrations and scope limitations are explainable. Primary paths `src/core/extractor.ts, src/core/callback-resolution.ts`.
- **E6** · Corpus and CLI contracts fail on mismatches and pass documented checks. Primary paths `benchmarks/, tests/, .github/workflows/`.
- **E7** · Reports explain evidence and baseline decisions preserve compatibility. Primary paths `src/reporters.ts, src/core/baseline.ts`.
- **E8** · Bilingual documentation and version gates agree with recorded evidence. Primary paths `docs/, README.md, test-quality-audit/`.

Close an epic after recording acceptance evidence for all its tasks and the applicable milestone decision. Cross-version epics close in v1.3.

### Dependencies and phase estimates

The phases group work for planning. Task links below govern execution, and independent work can proceed in parallel.

| Phase     | Workstream                                   | Tasks                                                                                                                                    | Rough person-days |
| --------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------: |
| 1         | Safety, API010 and gate contract             | [TASK-001](#task-001), [TASK-002](#task-002), [TASK-006](#task-006), [TASK-007](#task-007), [TASK-008](#task-008), [TASK-009](#task-009) |               5–7 |
| 2         | Ownership, catalog, validation and summaries | [TASK-003](#task-003), [TASK-004](#task-004), [TASK-005](#task-005), [TASK-012](#task-012), [TASK-031](#task-031)                        |            5.5–10 |
| 3         | AST reuse, performance and traversal         | [TASK-013](#task-013), [TASK-014](#task-014), [TASK-015](#task-015), [TASK-016](#task-016), [TASK-017](#task-017)                        |               6–9 |
| 4         | Rule accuracy, discovery and scope           | [TASK-010](#task-010), [TASK-011](#task-011), [TASK-018](#task-018), [TASK-019](#task-019), [TASK-020](#task-020)                        |               5–8 |
| 5         | Benchmark, CLI and CI                        | [TASK-021](#task-021), [TASK-022](#task-022), [TASK-023](#task-023), [TASK-024](#task-024), [TASK-025](#task-025)                        |               6–9 |
| 6         | Reports, baseline review and documentation   | [TASK-026](#task-026), [TASK-027](#task-027), [TASK-028](#task-028), [TASK-029](#task-029), [TASK-030](#task-030)                        |               4–7 |
| **Total** |                                              | 31                                                                                                                                       |       **31.5–50** |

Individual task estimates sum to 29–47 person-days. Phase 2 adds the provisional 0.5–2 person-days for TASK-031 to the original rough range. The resulting phase total is 31.5–50. Reconcile the estimates before scheduling, especially if the compatible path is infeasible. A person-day means one person’s effective development time, including tests and necessary documentation. External approval, review and release waiting time is excluded.

### Milestone entry and exit criteria

**v1.2.2 — Correctness and reliability (folded into v1.3)**

- [x] Record the release decision using the TASK-001 reproductions and TASK-002 identity contract as evidence: revised release plan on 2026-12-31 skips a standalone v1.2.2 release and folds all v1.2.2 fixes into v1.3.
- [x] Output collision protection and atomic writes pass. Inputs and existing reports survive failures.
- [x] API010 positive and negative cases pass, and catalog-backed snapshot validation rejects illegal combinations.
- [x] Preserve public JSON, score formulas, exit codes and FAKE-only blocking. Unambiguous cases pass the 0/1/2 contract.
- [x] TASK-031 verifies compatible fixes (fail-closed rejection of zero/multiple v1 line-range matches) and records the revised plan folding v1.2.2 into v1.3. TASK-003 passes the full contract in v1.3.
- [x] Run documented tests, lint, type checks, formatting, build and benchmark checks, and reconcile bilingual documentation.

**v1.3 — Static analysis hardening**

- [x] Record the v1.2.2 gate decision (folded into v1.3). The opt-in identity and public-contract migration was independently approved before implementation and is complete.
- [x] The full ownership and CLI exit matrix passes, including shared helpers, same-line tests, INVALID and malformed envelopes.
- [x] All 31 rules have legal outcome contracts, FAKE review is complete, and positive and negative benchmark cases run in CI.
- [x] File AST and test-fact reuse have measured evidence and unchanged outputs. Record time, memory and traversal counts.
- [x] Discovery limitations are explainable. Record automatic-domain and baseline decisions, preserving unapproved defaults and matching semantics.
- [x] Reports are traceable. Material HTML changes have a prototype and visual acceptance evidence for matching states. Bilingual documentation and Project evidence agree.

v1.5 entry requires core task evidence or explicitly approved exceptions and independent Evidence Contract design approval. Each future adapter still requires its own design review.

### Scope boundaries

Keep analysis deterministic, offline and source-only. These versions do not execute reviewed tests, add runtime, mutation or LLM adapters, or change FTR and Trust Score formulas. Avoid worker pools, persistent caches and independent services without measurement. For behavior changes, observe focused RED then verify GREEN. Design and documentation tasks record review evidence.

### v1.2.2 — Correctness and reliability

<a name="task-001"></a>

#### TASK-001 Review-to-gate regressions

- Priority · P0 · E1
- Type · Validation
- Risk · High · Gate regressions may block or miss CI failures.
- Estimate · 0.5–1 person-days
- Dependencies · None

**Implementation**

- Run real source through review, envelope projection, decision and gate. Cover same-line tests, file-local shared helpers, named callbacks and nested suites.
- Cover WEAK-only, FAKE, INVALID and unassessed inputs. Capture failing reproductions separately from the normal passing suite while the defect remains open.

**Acceptance**

- [x] Record focused RED and the actual exit codes. Unambiguous WEAK, FAKE and INVALID gate inputs return 0, 1 and 2.
- [x] Track each unresolved ownership case in TASK-031 and TASK-003. Promote reproductions to ordinary regression tests when fixed.

<a name="task-002"></a>

#### TASK-002 Test identity contract

- Priority · P0 · E1
- Type · Design
- Risk · High · A public identity change can break consumers.
- Estimate · 1 person-day
- Dependencies · [TASK-001](#task-001)

**Implementation**

- Review the [approved identity contract](./test-identity.md) before implementing the public migration.
- Separate registration, callback and evidence locations. Define deterministic identity for repeated names, nested suites and shared callbacks.
- Distinguish a static parameterized registration site from runtime-expanded instances. Document stability limits across edits, file moves and repeated runs.
- Decide how shared evidence maps to multiple owners, how findings are ordered and deduplicated, and how per-owner associations affect FTR and per-finding Trust Score. Compare old and proposed summaries without changing the formulas.
- Verify the TASK-031 counterexample and compare v1 JSON and envelope migration options. Identify which ownership cases the v1 contract can represent without losing information.

**Acceptance**

- [x] Review unique-owner and shared-evidence examples, score and count comparisons, and a versioned migration matrix. Public format changes received independent approval.
- [x] Record the compatible subset and the unrepresentable cases. The reproduced helper counterexample requires an explicit release exception or a revised plan for v1.2.2. TASK-003 remains required for v1.3.

<a name="task-004"></a>

#### TASK-004 Unify classification and summaries

- Priority · P1 · E1
- Type · Implementation
- Risk · Medium · Formula drift can invalidate snapshot comparisons.
- Estimate · 1 person-day
- Dependencies · [TASK-001](#task-001)

**Implementation**

- Extract shared pure classification and summary calculations for audit and snapshot validation. Preserve classification precedence and public fields.
- Count parser diagnostics as separate audit items, including multiple diagnostics in one file. Preserve the FTR and Trust Score formulas.

**Acceptance**

- [x] Equal inputs produce equal summaries. Altered counts, ratios and scores are rejected.
- [x] Cover empty inputs, multiple findings per test, multiple parser diagnostics and mixed test/diagnostic summaries.

<a name="task-005"></a>

#### TASK-005 Validate static snapshots

- Priority · P0 · E1
- Type · Implementation
- Risk · High · Invalid snapshots can bypass or falsely trigger gates.
- Estimate · 1 person-day
- Dependencies · [TASK-004](#task-004), [TASK-012](#task-012)

**Implementation**

- Validate rule IDs and legal classification, severity and confidence tuples using the catalog. Check parser constraints and associations supported by each snapshot version.
- Keep decision and gate validation consistent. A structurally valid snapshot cannot prove its source or producer is authentic. Prefer same-job generated snapshots in CI.

**Acceptance**

- [x] Unknown rules, UT002 with STRONG, UNASSESSED findings and illegal tuples exit 2. Valid multi-outcome rules and WEAK-only gates pass.
- [x] Reject invalid parser associations and unknown test IDs where the approved identity contract applies. Preserve FAKE-only blocking.

<a name="task-006"></a>

#### TASK-006 Protect input paths

- Priority · P0 · E2
- Type · Implementation
- Risk · High · An output collision can overwrite user input.
- Estimate · 0.5–1 person-days
- Dependencies · None

**Implementation**

- Protect the explicit input and all discovered test files, including files excluded by configuration or changed-file selection. Protect explicitly supplied config, policy, baseline and evidence files.
- Compare resolved paths and relevant filesystem aliases before writing. Include symlinked parent paths and existing file aliases in regression fixtures.

**Acceptance**

- [x] Collisions exit 2 and preserve input bytes for direct, directory, filtered and aliased inputs. An unrelated existing report can still be replaced.

<a name="task-007"></a>

#### TASK-007 Isolate temporary writes

- Priority · P0 · E2
- Type · Implementation
- Risk · High · Failed writes may damage existing files.
- Estimate · 0.5 person-days
- Dependencies · [TASK-006](#task-006)

**Implementation**

- Create an exclusive temporary file beside the target, write and rename it atomically. Clean up only files created by this operation.
- Handle temporary-file creation failure without removing a pre-existing file. Preserve the target on write or rename failure.

**Acceptance**

- [x] Simulated create, write and rename failures preserve the previous report and unrelated temporary files. Successful writes leave no owned residue.

<a name="task-008"></a>

#### TASK-008 Normalize input failures

- Priority · P1 · E2
- Type · Implementation
- Risk · Medium · Input errors can obscure CLI failure causes.
- Estimate · 0.5–1 person-days
- Dependencies · [TASK-006](#task-006), [TASK-007](#task-007)

**Implementation**

- Handle expected read, scan, path and output failures at the CLI boundary. Include file reads after selection and retain existing typed errors for configuration, changed files, policy, baseline and evidence inputs. Unexpected exceptions propagate.
- Exercise missing and unreadable inputs, invalid paths and failed report writes.

**Acceptance**

- [x] Expected input and output failures exit 2 with actionable messages. Unexpected exceptions remain visible.

<a name="task-009"></a>

#### TASK-009 Narrow API010

- Priority · P1 · E3
- Type · Implementation
- Risk · High · A false FAKE can block a valid CI run.
- Estimate · 1–1.5 person-days
- Dependencies · None

**Implementation**

- Require a statically supported request receiver and method. Check local shadowing and asynchronous propagation before reporting a swallowed request.
- Cover await, return await, returned or unawaited promises, rethrows and empty catches. Bound messages to the observed source.

**Acceptance**

- [x] Map.clear, shadowed receivers and rethrows never trigger API010 FAKE. A recognized awaited request with an empty catch still triggers.
- [x] Do not claim an unawaited rejection was caught. Use WEAK or omit when receiver or propagation evidence is uncertain.
- [x] Exclude literal-false `while` bodies and `for` bodies/incrementors; retain reachable `for` initializers and the first `do...while` iteration. Five [loop regressions](../tests/core/api010.test.ts) cover these boundaries; the full local suite passes 582 tests and the benchmark passes 43/43.

<a name="task-012"></a>

#### TASK-012 Declare legal rule outcomes

- Priority · P0 · E3
- Type · Implementation
- Risk · High · Inconsistent catalogs can admit invalid gate inputs.
- Estimate · 1–1.5 person-days
- Dependencies · None

**Implementation**

- Declare all legal classification, severity and confidence tuples per rule. Share the catalog contract across engine, policy, decision, benchmark and documentation checks.
- Keep parser outcomes explicit and preserve the version 1 benchmark projection of rule ID and classification.

**Acceptance**

- [x] All 31 IDs have tested outcomes, including both UT001 variants. Invalid tuples fail validation. English and Chinese catalog definitions match emitted findings.
- [x] Contract tests compare actual rule outputs with the catalog without changing existing public fields.

<a name="task-031"></a>

#### TASK-031 Resolve compatible ownership defects

- Priority · P0 · E1
- Type · Implementation
- Risk · High · A false compatibility claim can leave the gate unreliable.
- Estimate · 0.5–2 person-days
- Dependencies · [TASK-001](#task-001), [TASK-002](#task-002), [TASK-004](#task-004), [TASK-005](#task-005)

**Implementation**

- Implement only ownership corrections proven safe under the existing v1 JSON and envelope semantics. Record the unrepresentable shared-helper case demonstrated below.
- Run TASK-001 through the real projection, decision and gate. Reject v1 non-parser findings that match zero or multiple test line ranges. Obtain an explicit release exception for unresolved cases or replan. Keep strict validation.

**Acceptance**

- [x] Focused regressions cover representable v1 paths, same-line/helper ownership rejection and the identical-snapshot counterexample; the counterexample is recorded without claiming full repair. See [v1 compatibility regressions](../tests/core/identity-v1-compatibility.test.ts) and the [CLI 0/1/2 matrix](../tests/core/cli-chain.test.ts).
- [x] v1 Decision/Gate rejects findings with zero or multiple matching test line ranges. The CLI regression confirms ambiguous evidence returns `2` while unambiguous cases preserve the documented `0`/`1`/`2` outcomes.
- [x] Record a release decision for the unrepresentable v1 shared-helper ownership case: on 2026-12-31, the maintainer revised the release plan to skip a standalone v1.2.2 release and fold all v1.2.2 fixes into v1.3, where opt-in v2 ownership (TASK-003) passes the full contract while v1 retains fail-closed ambiguity rejection.

**v1 ownership counterexample**

Use the same file path and keep both helper declarations on one line. In variant A, the code below associates UT002 with test a. In variant B, swap the two helper bodies. UT002 then belongs to test b. The v1 tests, findings and summary were identical in the local static reproduction.

<!-- prettier-ignore -->
```ts
import { test, expect } from 'vitest';
function bad() { expect(1).toBe(1); } function ok() { expect(2).toBe(3); }
test('a', () => { bad(); }); test('b', () => { ok(); });
```

### v1.3 — Static analysis hardening

<a name="task-003"></a>

#### TASK-003 Implement test ownership

- Evidence · [identity-v2](../tests/core/identity-v2.test.ts), [decision](../tests/core/identity-decision.test.ts), [gate](../tests/core/gate.test.ts), and [shared-owner benchmark](../tests/core/benchmark-ownership.test.ts).
- Priority · P0 · E1
- Type · Implementation
- Risk · High · Incorrect ownership can invalidate decisions and gates.
- Estimate · 1–2 person-days
- Dependencies · [TASK-001](#task-001), [TASK-002](#task-002), [TASK-031](#task-031) for the v1 characterization (per the 2026-12-31 revised release plan, standalone v1.2.2 is folded into v1.3).

**Implementation**

- After contract approval, assign deterministic IDs to static registrations and carry them into non-parser findings and decision indexes. Emit one association per owning test for a shared helper, retaining its real source location.
- Update public types, JSON and envelope projection, the reference workflows and versioned readers according to the approved migration. Do not silently reinterpret v1 or claim runtime parameterized instances.

**Acceptance**

- [x] TASK-001 ownership cases pass through review, decision and gate. Shared-helper evidence stays with the correct owners without cross-association.
- [x] Reject missing or duplicate test-record IDs, unknown finding owners and invalid parser associations. Multiple findings may reference one test. Verify the approved v1 compatibility or rejection policy.

<a name="task-010"></a>

#### TASK-010 Review all FAKE rules

- Priority · P1 · E3
- Type · Validation
- Risk · Medium · Broad predicates can produce false blocking findings.
- Estimate · 2–3 person-days
- Dependencies · [TASK-009](#task-009)

**Implementation**

- Review every FAKE outcome for necessary evidence, reachability and negative controls. Record rule-specific decisions.
- Include UT001 implicit/helper/conditional calls, UT002 literals and negation, UT003 side effects and identity, UT008 catch/finally reachability, UT012 chained/returned expect, UT013 assertion counts, API010 requests, E2E001 custom assertions, E2E006 catch context and E2E008 promises.

**Acceptance**

- [x] Each FAKE outcome has representative positive and negative regression evidence. Uncertain patterns yield WEAK or no finding. The [rule review](./fake-rule-review.md) records changed behavior.
- [x] Four [helper callback regressions](../tests/core/fake-boundaries.test.ts) exclude parameter calls after `return`/`throw` and inside literal-false branches from callback execution evidence.
- [x] Five additional [callback mutation regressions](../tests/core/fake-boundaries.test.ts) keep direct, destructuring and conditional parameter writes before invocation uncertain; preserve calls before writes and unrelated shadowed writes.
- [x] Eight nullish-coalescing regressions across [FAKE boundaries](../tests/core/fake-boundaries.test.ts) and [API010](../tests/core/api010.test.ts) exclude unreachable fallbacks after non-null primitive literals and retain `null` fallback assertions and requests.
- [x] Four expression-bodied arrow-helper [regressions](../tests/core/fake-boundaries.test.ts) extend parameter-write checks to direct/destructuring comma expressions while retaining unmodified calls and calls preceding writes.
- [x] Five default-parameter initializer [regressions](../tests/core/fake-boundaries.test.ts) keep direct and destructuring writes to the callback parameter in later parameter defaults uncertain while retaining unrelated defaults and the callback parameter's own default.

<a name="task-011"></a>

#### TASK-011 Design rule applicability

- Priority · P1 · E3
- Type · Design
- Risk · Medium · Default changes can alter existing findings.
- Estimate · 1 person-day
- Dependencies · [TASK-010](#task-010)

**Implementation**

- Map all 31 catalog IDs to framework and domain, distinguishing common and domain-specific rules and parser diagnostics. Evaluate no-assertion detection in API and E2E modes.
- Review the [current applicability matrix](./rule-applicability.md) and type-override examples. The draft retains current defaults pending the inference decision.
- Review overlap, duplicate findings, explicit --type overrides and compatibility impact before changing defaults.

**Acceptance**

- [x] Review the complete applicability matrix and examples of changed results. Shared execution and defaults remain unchanged. See the [review](./rule-applicability.md).
- [x] Record a deferral or track any approved behavior change with implementation, migration and regression criteria. The review defers changes to defaults.

<a name="task-013"></a>

#### TASK-013 Measure analysis performance

- Priority · P1 · E4
- Type · Validation
- Risk · Medium · An unreliable baseline can misdirect optimization.
- Estimate · 0.5–1 person-days
- Dependencies · None

**Implementation**

- Build reproducible single-file, multi-file, helper-chain and complex-matcher workloads. Record environment, source size, repetitions, elapsed time and peak memory.
- Count AST creations and principal traversals. Establish baseline before choosing a performance threshold.

**Acceptance**

- [x] Publish commands and measurements for 100, 200, 400 and 1,000 callbacks and multi-file memory. The [baseline](./performance-baseline.md) records machine-dependent timings as informational.

<a name="task-014"></a>

#### TASK-014 Reuse parsed source files

- Priority · P1 · E4
- Type · Implementation
- Risk · Medium · AST sharing can change extraction or memory retention.
- Estimate · 1–2 person-days
- Dependencies · [TASK-013](#task-013)

**Implementation**

- Pass the parsed TypeScript SourceFile through the internal analysis context for extraction and rule evaluation. Keep AST objects out of serialized reports.
- Measure AST lifetime and release references after each file where practical.

**Acceptance**

- [x] Instrument the standard audit to verify one main AST parse per file. Compare findings, JSON and memory against TASK-013. See the [measurement report](./performance-baseline.md).

<a name="task-015"></a>

#### TASK-015 Reuse test analysis facts

- Priority · P1 · E4
- Type · Implementation
- Risk · Medium · Cached facts can leak across callback scopes.
- Estimate · 2–3 person-days
- Dependencies · [TASK-014](#task-014)

**Implementation**

- Reuse bounded per-test assertion, matcher, native assertion and reachable-call facts. Preserve callback and lexical scope boundaries.
- Limit cached facts to the current analysis lifetime.

**Acceptance**

- [x] Corpus outputs remain equal. Instrument principal traversals and record changes in time and memory against the baseline. See the [measurement report](./performance-baseline.md).

<a name="task-016"></a>

#### TASK-016 Separate traversal responsibilities

- Priority · P1 · E4
- Type · Implementation
- Risk · Medium · Traversal changes can alter reachability evidence.
- Estimate · 1–2 person-days
- Dependencies · [TASK-015](#task-015)

**Implementation**

- Review shared reachability and scope handling in the existing traversal layer. Keep rule-specific predicates in rule modules.
- Cover helpers, shadowing, opaque callbacks and promise propagation before moving code.

**Acceptance**

- [x] Focused regressions pass with unchanged findings. The [architecture](./architecture.md) records traversal, callback execution and helper reachability boundaries.

<a name="task-017"></a>

#### TASK-017 Optimize changed-file selection

- Priority · P2 · E4
- Type · Implementation
- Risk · Low · Selection changes need compatibility checks.
- Estimate · 0.5–1 person-days
- Dependencies · [TASK-013](#task-013)

**Implementation**

- Use a Set for changed-file membership. Measure selecting before scanning and preserve repository-relative paths and ignored-directory behavior.
- Compare staged, unstaged, untracked, renamed and deleted files, subdirectory inputs and configuration filters.

**Acceptance**

- [x] Selection tests preserve the existing behavior for each case. The [measurements](./performance-baseline.md) support Set membership and retain the existing scan order.

<a name="task-018"></a>

#### TASK-018 Support anonymous Node tests

- Priority · P1 · E5
- Type · Implementation
- Risk · Medium · Registration parsing can miss or duplicate tests.
- Estimate · 1 person-day
- Dependencies · None

**Implementation**

- Support node:test callback-only and options forms, named callbacks, test/it aliases and empty-name registrations. Define deterministic display names and source locations.
- Include unsupported wrappers and unresolved callbacks as negative cases.

**Acceptance**

- [x] Supported registrations are extracted exactly once with stable names and locations, including an empty explicit name. Unknown wrappers are not inferred as tests. See the [registration regression](../tests/core/node-test-registration.test.ts).

<a name="task-019"></a>

#### TASK-019 Review automatic domain detection

- Priority · P1 · E5
- Type · Design
- Risk · Medium · Automatic defaults can change existing findings.
- Estimate · 1–2 person-days
- Dependencies · [TASK-011](#task-011), [TASK-018](#task-018)

**Implementation**

- Document current auto behavior and distinguish framework from domain. Evaluate request bindings, response use, Playwright API usage and mixed files.
- Specify explicit --type precedence and unknown handling. Prepare compatibility examples for design review.

**Acceptance**

- [x] Record an approved decision or explicit deferral with positive and ambiguous examples and expected finding changes. Automatic API inference is deferred. See the [decision](./rule-applicability.md#automatic-domain-decision).
- [x] Document current behavior in public docs. The [routing regression](../tests/core/domain-routing.test.ts) verifies overrides and mixed files. A future approved default change requires a separate implementation task.

<a name="task-020"></a>

#### TASK-020 Report extraction scope

- Priority · P1 · E5
- Type · Implementation
- Risk · Medium · Scope counts can mislead if their units differ.
- Estimate · 1–2 person-days
- Dependencies · [TASK-018](#task-018)

**Implementation**

- Track discovered supported files, selected files, parse attempts, candidate registrations, extracted callbacks, recognizable unsupported registrations and parser diagnostics. Define each count and its scope.
- Explain empty directories, no matches and zero extracted tests in text output. Keep v1 review JSON unchanged and include the optional scope object only in opt-in v2 JSON. TASK-027 covers HTML presentation.

**Acceptance**

- [x] Distinguish the three empty-result causes and filtered files. Scope notes do not create FAKE or change exit semantics. Existing parser INVALID behavior remains unchanged. See [extraction scope](./architecture.md#extraction-scope).
- [x] Verify count relationships for multiple diagnostics per file, unchanged v1 JSON shape, v2 scope output and compatibility with the strict decision projection. See [scope regressions](../tests/core/extraction-scope.test.ts).

<a name="task-021"></a>

#### TASK-021 Complete benchmark rule cases

- Priority · P1 · E6
- Type · Validation
- Risk · Medium · Incorrect labels can conceal rule regressions.
- Estimate · 1–2 person-days
- Dependencies · [TASK-012](#task-012)

**Implementation**

- Add missing positive IDs UT001, UT004, UT008, API001, E2E001–E2E004 and PARSER001. Add missing non-trigger coverage for E2E008, E2E009 and PARSER001.
- Include separate FAKE and WEAK cases for multi-outcome rules, an independent parser error fixture, source provenance and expected results.

**Acceptance**

- [x] Every one of the 31 catalog IDs has positive and negative evidence. The [fixture report](./benchmark-coverage.md) records source provenance and conformance boundaries.

<a name="task-022"></a>

#### TASK-022 Verify benchmark ownership

- Evidence · [benchmark ownership tests](../tests/core/benchmark-ownership.test.ts), [43-case manifest](../benchmarks/manifest.json), [shared helper fixture](../benchmarks/regression/shared-fake-assertion.test.ts).
- Priority · P1 · E6
- Type · Implementation
- Risk · Medium · Manifest changes can break existing fixtures.
- Estimate · 1–2 person-days
- Dependencies · [TASK-003](#task-003), [TASK-021](#task-021)

**Implementation**

- Extend the manifest with versioned test ownership and optional evidence location. Compare exact finding identities as multisets, preserving distinct owners of shared evidence.
- Detect duplicates, omissions and unexpected findings. Migrate the manifest after TASK-002 and TASK-003 approval. Keep the version 1 reader unchanged.

**Acceptance**

- [x] Assigning a finding to the wrong test fails even when aggregate IDs match. Duplicate, missing and unexpected findings fail; v1 follows the documented migration policy.
- [x] Cover multiple findings from one rule and shared-helper locations without treating distinct owners as accidental duplicates.

<a name="task-023"></a>

#### TASK-023 Build regression corpus

- Priority · P1 · E6
- Type · Validation
- Risk · Medium · Unrepresentative fixtures can conceal regressions.
- Estimate · 2–3 person-days
- Dependencies · [TASK-010](#task-010), [TASK-021](#task-021)

**Implementation**

- Add source-only Jest, Vitest, Node assert, API and Playwright cases for page objects, locators, helpers, fixtures, shared assertions, parameterization, conditional assertions and promise chains.
- Add independent regressions for confirmed defects. Organize rule cases, false positives, false negatives and compatibility fixtures with provenance.

**Acceptance**

- [x] Each regression case records [provenance](../benchmarks/regression/provenance.json), expected findings and exclusions in the [manifest](../benchmarks/manifest.json). The audit reads source only and never imports or executes fixtures. See the [regression corpus](./regression-corpus.md).

<a name="task-024"></a>

#### TASK-024 Run full benchmark in CI

- Priority · P1 · E6
- Type · Validation
- Risk · Medium · CI changes can hide or introduce failures.
- Estimate · 0.5 person-days
- Dependencies · [TASK-021](#task-021), [TASK-022](#task-022), [TASK-023](#task-023)

**Implementation**

- Run npm run benchmark in the documented CI validation path. Retain the ordinary review exit-code check and document the same local command.
- Exercise incorrect expected IDs, missing findings, unexpected findings and non-trigger violations. Retain the workflow Node.js 20 baseline.

**Acceptance**

- [x] Local CLI tests exercise wrong ownership, missing, unexpected and non-trigger findings. The 43-case benchmark passes and review benchmarks returns the documented 1.
- [x] Node.js 20 remote GitHub Actions CI passed on PR #19, run 72 for commit `85203fc`. See the [CI run](https://github.com/AI-Native-QA-Lab/ai-test-auditor/actions/runs/51538835785).

<a name="task-025"></a>

#### TASK-025 Verify the CLI workflow

- Evidence · [CLI chain tests](../tests/core/cli-chain.test.ts), [GitHub reference workflow tests](../tests/github-reference-workflow.test.ts), and [v2 identity-to-gate tests](../tests/core/identity-decision.test.ts).
- Priority · P1 · E6
- Type · Validation
- Risk · Medium · Exit code regressions can affect automation.
- Estimate · 1–1.5 person-days
- Dependencies · [TASK-001](#task-001), [TASK-003](#task-003), [TASK-005](#task-005), [TASK-009](#task-009)

**Implementation**

- Exercise real source through CLI review, JSON and envelope projection, decision and gate. Include external helpers and same-line tests.
- Verify commands independently when the reference workflow stops early. Distinguish malformed envelopes from valid INVALID snapshots and cover both advisory and gate reference projections.

**Acceptance**

- [x] Existing v1 exit-code matrix and v2 identity, decision and gate paths pass local regressions.
- [x] Verify the advisory workflow remains non-blocking for FAKE and the opt-in gate blocks it.

**Command exit-code acceptance matrix**

| Scenario                              | Review | Decision | Gate |
| ------------------------------------- | -----: | -------: | ---: |
| Unassessed / no finding               |      0 |        0 |    0 |
| WEAK only                             |      0 |        0 |    0 |
| FAKE                                  |      1 |        0 |    1 |
| Valid INVALID snapshot                |      2 |        0 |    2 |
| Malformed envelope                    |      — |        2 |    2 |
| External helper FAKE                  |      1 |        0 |    1 |
| Same-line tests, WEAK only            |      0 |        0 |    0 |
| Same-line tests sharing a FAKE helper |      1 |        2 |    2 |

Decision may return 0 for a valid INVALID snapshot. The reference workflow may stop when Review returns 2, so malformed envelopes are also checked independently. TASK-003 v2 ownership and TASK-031's fail-closed v1 shared-helper case are covered by the local CLI and identity regressions.

<a name="task-026"></a>

#### TASK-026 Explain score denominators

- Evidence · [report ownership tests](../tests/report-ownership.test.ts) and the bilingual HTML/text summaries.
- Priority · P1 · E7
- Type · Implementation
- Risk · Medium · Ambiguous scores can overstate static evidence.
- Estimate · 0.5–1 person-days
- Dependencies · [TASK-004](#task-004), [TASK-027](#task-027)

**Implementation**

- Show FAKE, WEAK, INVALID and UNASSESSED counts and actual audit scope before scores in text and HTML. Use the TASK-027 visual baseline for HTML.
- Explain FTR as FAKE / (FAKE + WEAK + INVALID) × 100, including separate parser diagnostic audit items. Explain Trust Score deductions per finding and the difference from extracted callback count.
- Preserve formulas, JSON and existing exit behavior.

**Acceptance**

- [x] Text and HTML explain zero assessed items, parser diagnostics and per-finding Trust Score deductions. Scores remain heuristic and do not establish test strength.
- [x] HTML matches the approved prototype for the same data, state and viewport.

<a name="task-027"></a>

#### TASK-027 Show finding ownership

- Evidence · [report implementation](../src/report-ownership.ts), [renderer tests](../tests/report-ownership.test.ts), and the matching screenshots in [visual baseline](./visual-report-baseline.md).
- Priority · P1 · E7
- Type · Implementation
- Risk · Medium · Incorrect links or visual changes can impair tracing.
- Estimate · 1–2 person-days
- Dependencies · [TASK-003](#task-003), [TASK-004](#task-004), [TASK-020](#task-020)

**Implementation**

- Before material HTML changes, prepare a viewable prototype and visual acceptance baseline covering finding ownership, scope diagnostics and the TASK-026 score summary.
- Show the approved test identity, real evidence location and helper origin where applicable. Integrate scope diagnostics in HTML and preserve escaping and bilingual labels.
- Compare prototype and implementation using the same page, state, data, zoom and viewport.

**Acceptance**

- [x] A reviewer can navigate from a finding to its test registration and evidence. See the matching [visual evidence](./visual-report-baseline.md) for desktop, mobile and parser states.
- [x] The approved prototype and implemented score summary were compared at matching states and viewports.

<a name="task-028"></a>

#### TASK-028 Review baseline stability

- Evidence · [baseline stability tests](../tests/core/baseline-stability.test.ts) and [decision record](./baseline-stability.md).
- Priority · P2 · E7
- Type · Design
- Risk · Medium · Identity changes can invalidate saved baselines.
- Estimate · 1 person-day
- Dependencies · [TASK-003](#task-003)

**Implementation**

- Evaluate current baseline identity using ruleId, filePath, line, classification and severity. Test inserted lines, file moves and duplicate findings.
- Compare versioned fingerprint options and migration costs after test identity is available.

**Acceptance**

- [x] Record examples, trade-offs and the decision to preserve version 1 baseline matching. A fingerprint migration remains a separately approved design.

<a name="task-029"></a>

#### TASK-029 Reconcile public documentation

- Evidence · [bilingual contract and documentation guards](../tests).
- Priority · P1 · E8
- Type · Documentation
- Risk · Medium · Documentation drift can misstate public behavior.
- Estimate · 1–1.5 person-days
- Dependencies · [TASK-011](#task-011), [TASK-016](#task-016), [TASK-020](#task-020), [TASK-025](#task-025), [TASK-026](#task-026), [TASK-027](#task-027), [TASK-028](#task-028)

**Implementation**

- Reconcile AGENTS, both READMEs, architecture, requirements, rules, context, Roadmap and bilingual Skill assets with delivered behavior.
- Check stable version, actual file selection order, HTML and auto behavior, API scope, rule outcomes, CLI examples and migration notes. Include SKILL.md, SKILL_ZH.md, prompts, examples and evals. Record process evidence in Chinese history.

**Acceptance**

- [x] Bilingual structure, facts, links, command examples and rule counts agree with implementation. Source examples and all review findings remain static and are never executed.

<a name="task-030"></a>

#### TASK-030 Close version acceptance

- Priority · P1 · E8
- Type · Documentation
- Risk · Medium · Incomplete evidence can overstate release readiness.
- Estimate · 0.5–1 person-days
- Dependencies · [TASK-008](#task-008), [TASK-017](#task-017), [TASK-019](#task-019), [TASK-023](#task-023), [TASK-024](#task-024), [TASK-029](#task-029)

**Implementation**

- Review both milestones against task evidence, dependencies, release gates and non-goals. Reconcile the bilingual Roadmap with Project cards.
- Preserve v1.5 Evidence Contract and later semantic, mutation, requirement and Change-to-Test proposals with independent design gates.

**Acceptance**

- [x] Every task has evidence or a specifically approved applicable exception. The v1.3 ownership and CLI contracts pass fully; standalone v1.2.2 is folded into v1.3, and remaining v1 identical-snapshot limits are documented.

## v1.5 — Evidence Contract

**Design gate:** independent design approval is required before implementation.

Contract & implementation: [Evidence contract](./evidence-contract.md) (implemented locally: schema validator, fixtures, repeatable `--evidence` CLI flag, input/output collision safety, fail-closed `testId` resolution, bilingual text & HTML projection, and end-to-end invariance regressions).

Define a versioned, source-attributed external-evidence envelope for semantic, mutation, runtime, coverage, requirement, and change inputs. It must preserve provenance, confidence, and schema validation. External evidence can be displayed or prioritized, but must never rewrite deterministic findings, classifications, FTR, Trust Score, exit semantics, or gate inputs.

Initial cards: `Evidence envelope design`, `Schema validator and fixtures`, `Reporter projection`, `Bilingual contract documentation`, `Compatibility validation`.

The under-review API scenario proposal below depends on this contract being able to keep requirement applicability, source-to-scenario links, assertion observations, runtime results, and provenance as separate evidence. This is a proposal for review, not approved v1.5 scope.

## v2.0 — Semantic Test Auditor

The runtime, mutation, and LLM adapters remain future evidence layers and are not delivered by v1.2.

**Design gate:** independent design approval and safety review are required.

Explore structured evidence about test intent, observed oracles, missing oracles, and surviving-bug hypotheses. Providers, credentials, network use, and execution must be explicit opt-ins; `--no-ai` remains supported. The result is review evidence, not a `FAKE` rewrite, `STRONG` classification, or default test generation.

## v2.1–v2.7 — Evidence-specific extensions

These versions each require an approved preceding evidence contract: v2.1 API semantic audit, v2.2 E2E semantic audit, v2.3 explicit mutation runtime, v2.5 Change-to-Test analysis, and v2.7 requirement traceability. They must use distinct evidence namespaces, not silently expand the static rule catalog or imply execution. Each Epic starts with a design, contract/fixture, report projection, and boundary-validation card.

### v2.1 proposal: API scenario traceability (under review)

**Status:** Draft for maintainer review. It is not approved, scheduled, or implementation-ready. The existing design gate remains in force.

#### Problem and current boundary

The current API rules evaluate one extracted test callback at a time. API001–API010 detect bounded assertion patterns such as status-only checks, existence-only body checks, request echoes, empty results, and swallowed request errors. They do not identify an API operation, define its required scenarios, or determine whether a test suite includes happy-path, invalid-input, authorization, not-found, conflict, boundary, or other applicable cases. See the [API rules](../src/rules/api.ts) and [rule catalog](./rules.md).

There is also a current classification limitation: the extractor marks Playwright callbacks as `e2e` and other supported callbacks as `unknown`; `--type auto` keeps that extracted value. Explicit `--type api` overwrites the type for every selected callback, which is coarse for a mixed directory. See the [extractor](../src/core/extractor.ts) and [review type handling](../src/core/audit.ts). The first work must characterize and improve this existing API path before adding suite-level scenario reporting.

#### Goals

- Distinguish per-test assertion quality from test-suite scenario traceability.
- Let a project state which scenarios are required, optional, not applicable, or not yet decided for each operation.
- Link statically visible tests to operations and scenarios with explicit evidence and uncertainty.
- Show whether recognized assertion evidence exists, separately from whether a test was executed and passed.
- Keep the existing static findings, classifications, FTR, Trust Score, exit codes, and `FAKE`-only gate unchanged.

#### Non-goals for the first slice

- Do not infer a universal scenario checklist for every endpoint. Authentication, pagination, idempotency, and other cases are operation-specific.
- Do not call an unlinked scenario a proven missing test when the source scan is incomplete or the test uses unsupported dynamic helpers.
- Do not claim that a source link proves a scenario ran, passed, or asserted the correct business result.
- Do not produce a scenario coverage percentage until the required-scenario denominator and evidence semantics have been reviewed and validated.
- Do not add Java parsing or reviewed-source execution, access networks or credentials, or use an LLM in the first API slice.

#### Proposed evidence model

Keep three evidence layers separate:

1. **Test quality:** existing static findings for an individual callback, such as API001 or API010.
2. **Scenario traceability:** operation and scenario references found in a reviewed manifest or statically recognized source. This reports association, not execution or correctness.
3. **Runtime evidence:** optional imported test results in a later, explicit adapter. A runtime result must retain its report source and must not alter static findings.

A versioned, project-owned JSON scenario manifest is the proposed normative input. OpenAPI may seed the operation inventory, but it does not define the project's required business scenarios. Each operation should use a stable `operationId` or project ID, HTTP method, and path. Each scenario should have an ID, applicability (`required`, `optional`, `not_applicable`, or `unknown`), and an optional rationale. Example:

```json
{
  "version": 1,
  "operations": [
    {
      "id": "users.create",
      "method": "POST",
      "path": "/users",
      "scenarios": [
        { "id": "success", "applicability": "required" },
        { "id": "invalid-email", "applicability": "required" },
        {
          "id": "unauthenticated",
          "applicability": "not_applicable",
          "reason": "Public registration endpoint"
        }
      ]
    }
  ]
}
```

For each operation/scenario pair, report separate fields:

- **Source link:** `linked`, `candidate`, `no_source_match`, or `unassessed`.
- **Assertion observation:** `recognized`, `weak_only`, `none_recognized`, or `unassessed`; this does not judge business correctness.
- **Runtime result:** absent unless supplied by a separately versioned report adapter; never infer it from source.
- **Provenance:** manifest/spec version, scanned path set, source locations, mapping method, and any parser or unsupported-pattern limitation.

`no_source_match` is valid only for a complete, declared scan scope. A partial selection, parse diagnostic, unsupported request helper, dynamic endpoint, or ambiguous mapping must yield `unassessed` or `candidate`, not a definitive absence claim.

#### Proposed source-to-scenario mapping

Use the following evidence order, subject to a fixture-backed review of supported request clients:

1. Explicit test-to-operation/scenario mapping in the versioned manifest or a referenced mapping file.
2. Exact statically visible HTTP method and literal path recognized in a supported JS/TS request form.
3. Test title, file name, or indirect helper resemblance as a candidate only; never as a deterministic link by itself.

Dynamic paths, opaque wrappers, generated test cases, and multiple possible operations remain `candidate` or `unassessed`. One test may link to several scenarios only when explicit data or supported static syntax establishes that relationship. The implementation must not execute test code to resolve it.

#### Proposed sequence

| Stage                            | Scope                                                                                                                                                                  | Evidence to review                                                                                                                      |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| 0. Existing API path hardening   | Characterize `auto`, explicit `--type api`, and mixed directories; select conservative API identification signals; review current API rule positives and non-triggers. | Focused regression fixtures, including mixed API/unit tests and ambiguous/dynamic requests.                                             |
| 1. v1.5 evidence contract        | Define versioned operation/scenario inputs, source-link states, applicability, provenance, and strict separation from runtime results.                                 | Schema fixtures for valid, invalid, partial-scan, and unknown-applicability cases.                                                      |
| 2. v2.1 JS/TS traceability slice | Build an operation-by-scenario report from the manifest and supported static request forms; preserve the current `ata review` JSON contract.                           | Labeled fixtures with happy path, negative, boundary, not-applicable, ambiguous, and unsupported cases; exact non-trigger expectations. |
| 3. Later runtime adapter         | Consider importing test execution results only after the evidence contract is approved; keep it opt-in and separately attributed.                                      | Compatibility and provenance checks proving runtime inputs cannot rewrite static findings or gate behavior.                             |

The initial report should be a separate, versioned traceability result (candidate CLI: `ata trace-api <tests> --contract <manifest>`), rather than adding inferred coverage claims to existing review JSON. The command name and presentation remain open for review. Java can consume the same language-neutral scenario contract later through a separate language extractor; Java is not part of this v2.1 slice.

#### Acceptance evidence

- API classification behavior is documented for `auto`, explicit type selection, and mixed directories; ambiguous cases stay unassessed.
- Every scenario result names its source link state, assertion observation, scan scope, and evidence provenance.
- Required scenarios without a source match are phrased as “no source match in the scanned scope,” never as proof that no test exists.
- Static scenario traceability does not change rule IDs, `FAKE`/`WEAK`/`UNASSESSED`, current JSON review semantics, scores, exit codes, or gate inputs.
- Fixtures include positive links, negative controls, ambiguous mappings, unsupported clients, incomplete scans, parser diagnostics, and not-applicable scenarios.
- English and Chinese contract, CLI, examples, and limitations remain aligned before implementation is considered complete.

#### Decisions for review

1. Is a project-owned JSON manifest the right normative source, with OpenAPI used only to seed operations?
2. Should the first matching slice support explicit mappings only, or also selected literal method/path request forms?
3. Should this be a separate `trace-api` command, or a separately namespaced projection from a future review command?
4. Which JS/TS request clients and test libraries should be represented in the first fixture corpus?
5. Should any built-in scenario templates be offered as optional suggestions, with no scenario automatically marked required?

Until these decisions are approved, the proposal does not add a release commitment, coverage target, framework guarantee, or implementation task.

## v3.0 — AI QA Agent and v3.x languages

**Design gate:** both are Epics, not implementation-ready features. Only after the evidence contracts are proven can an agent collect explicit evidence, challenge hypotheses, and present an uncertainty-labelled assessment. Additional languages are evaluated one at a time using language-specific extractors and fixtures while keeping evidence and assessment layers language-independent.

## Planning rules

- This Roadmap is the only detailed source for future version plans; README and Context summarize or link it, and GitHub Project mirrors execution state.
- Prefer explainable, source-backed evidence over rule-count growth.
- `FAKE` remains deterministic; contextual hints remain `WEAK` or omitted.
- Runtime, network, credentials, and CI gates remain explicit opt-in.
- Finding and assessment are separate layers; future evidence cannot silently change static conclusions.

## Non-commitments

No dates, providers, mutation engines, thresholds, coverage targets, future framework support, or compatibility guarantees are committed without maintainer decisions and validation evidence.
