<div align="right"><strong>English</strong> · <a href="./zh/evidence-contract.md">简体中文</a></div>

# Evidence contract proposal (v1.5)

**Status: implemented locally (`src/core/evidence.ts`, `src/cli.ts`, `src/reporters.ts`, `src/report-ownership.ts`).** Review decisions were recorded on 2026-12-31, and the schema validator, fixtures, repeatable `--evidence` CLI flag, input/output collision safety, fail-closed `testId` resolution, bilingual text & HTML evidence projection (with HTML escaping, empty-evidence, and parser-diagnostic states), and end-to-end `review -> decision -> gate` invariance regressions are implemented and verified. See the [roadmap](./roadmap.md#v15--evidence-contract).

## Current boundary and evidence

The static engine is deterministic and source-only. It does not import, execute, or evaluate reviewed test source, and it does not read credentials or use a network. The v1 advisory `ata decision` projection already rejects semantic/mutation attachments and unknown fields, keeping the decision envelope a pure projection of validated static summary facts.

There is currently no supported way to present external evidence next to findings. Ad hoc attachments would risk three failures: silently rewriting a deterministic classification, mixing producer claims into gate inputs, and losing the provenance that would let a reader judge how much to trust a record. This contract exists to prevent those failures by construction.

## Non-goals

- Do not execute reviewed tests, run mutation tools, call models, or access networks or credentials. Producers run outside this tool; the auditor only reads an explicit local evidence file.
- Do not add evidence kinds to the static rule catalog, and do not create new rule IDs for producer claims.
- Do not change FTR or Trust Score formulas, exit-code meanings (`0`/`1`/`2`), or the FAKE-only gate (`mode: "gate"`, `blockOn: ["FAKE"]`).
- Do not claim that linked evidence proves a test ran, passed, or asserted a correct business result.

## Proposed envelope

Evidence is a separate, versioned sidecar JSON file supplied explicitly (proposed future flag: `--evidence <path>`, repeatable). It is never embedded in review JSON, the decision envelope, or the gate envelope, so existing strict readers remain unchanged.

```json
{
  "version": "1",
  "producer": {
    "kind": "mutation",
    "name": "example-mutation-tool",
    "version": "1.0.0"
  },
  "generatedAt": "2026-12-31T00:00:00Z",
  "records": [
    {
      "id": "mutant-123-survived",
      "kind": "mutation.survived",
      "subject": { "testId": "<v2 test id>" },
      "summary": "Mutant in src/cart.ts survived the scanned suite.",
      "confidence": { "level": "high" },
      "provenance": {
        "sourcePath": "reports/mutation.json",
        "sourceLines": { "start": 10, "end": 12 }
      }
    }
  ]
}
```

- `producer.kind` is one of `semantic`, `mutation`, `runtime`, `coverage`, `requirement`, `change`. `name` and `version` identify the producing tool. A record `kind` must use the producer namespace, for example `mutation.survived` or `runtime.result`.
- `subject` references a test, not a finding, and carries the schema v2 `testId` only. V1 file/line subjects are not supported: line ranges cannot uniquely identify a test in general (see the [test identity contract](./test-identity.md)), so accepting them would require guessing.
- `summary` is bounded human-readable text supplied by the producer. The auditor validates its bounds but does not interpret it.
- `confidence` carries only `level` (`high`, `medium`, or `low`), describing the producer's claim about its own record. There is no rationale text, and confidence never upgrades or downgrades a static classification.
- `provenance` names where the claim came from (source file and, when known, source lines). Records without provenance are invalid: unattributed claims cannot be displayed.
- Optional envelope-level `generatedAt` (RFC 3339) is informational producer metadata. It must never affect ordering, validation, or gating.

## Validation (proposed)

- Strict shape: unknown fields at any level, missing required fields, wrong types, and unsupported `version` values are invalid input and exit `2` with an actionable message, following the existing CLI input-error boundary.
- Bounded size: at most 10,000 records per envelope; `id` at most 128 characters; `summary` at most 500 characters; producer `name`/`version` at most 128 characters each; total file size at most 16 MiB, enforced before parsing where practical.
- Unique record `id` values within one envelope; duplicates are invalid.
- Deterministic validation only: the reader checks structure, bounds, and internal consistency. It does not access the filesystem beyond the explicit evidence path, resolve producer claims, or compare them against execution.
- Input safety reuses the TASK-006/TASK-007 protections: an evidence path that collides with a discovered test file, an explicit input, or the requested report path is rejected before writing, and report writes remain isolated temporary files.
- Invalid evidence never falls back to a partial display. The command either validates the whole envelope or reports the input error; it does not guess.

## Reporter projection (proposed)

- Valid evidence renders as a separate, clearly labelled section in text/HTML reports, grouped by `kind`, with producer, confidence, provenance, and subject shown for every record. Unflagged tests remain `UNASSESSED`; evidence never labels a test `STRONG`.
- Evidence may annotate or order its own section for presentation. It must not reorder, filter, relabel, or annotate individual static findings, and it must not enter the JSON findings array or summary counts.
- Subject resolution fails closed: a `testId` that does not exist in the audit result makes the evidence input invalid (exit `2`) instead of attaching the record to a guessed test. Evidence therefore requires the schema v2 audit result.

## Invariance guarantees

With identical source, adding or removing an evidence file must leave all of the following byte-identical: findings (rule ID, classification, severity, confidence, locations, messages, remediation), classifications per test, summary counts, FTR, Trust Score, decision/gate results, and review/decision/gate exit codes. Any regression here is a contract violation, even if the new display looks useful.

## Acceptance evidence required before implementation is complete

- Schema fixtures: valid envelopes per producer kind, plus invalid cases (unknown field, duplicate `id`, bad confidence level, missing provenance, oversize input, unsupported version, unknown subject), each asserting exit `2` and an unchanged static result where applicable.
- Invariance regressions: review/decision/gate outputs with and without evidence are identical in every static field; the FAKE-only gate still blocks only on FAKE.
- Reporter fixtures: text/HTML evidence sections in English and Chinese, including the empty-evidence and parser-diagnostic states, following the TASK-027 visual-baseline process for HTML changes.
- Bilingual contract documentation (this proposal and its translation) updated in the same change as any implementation.

## Review decisions (recorded 2026-12-31)

1. **Bounds:** at most 10,000 records per envelope; `id` ≤ 128 characters; `summary` ≤ 500 characters; producer `name`/`version` ≤ 128 characters each; file ≤ 16 MiB.
2. **Subjects:** schema v2 `testId` only. V1 file/line subjects are unsupported and invalid.
3. **Input model:** sidecar JSON files via a repeatable `--evidence <path>` flag; no directory auto-discovery.
4. **Confidence:** bare `level` only (`high`/`medium`/`low`); no rationale text.
5. **First implementation slice:** schema validator and fixtures only. Reporter projection is deferred to a later approved slice.
6. **Timestamps:** optional envelope-level `generatedAt` is allowed as informational metadata and must never affect ordering, validation, or gating.

Recording these decisions does not by itself approve implementation or add a release commitment, adapter, or scheduled task. The [v2.1 API scenario traceability proposal](./roadmap.md#v21-proposal-api-scenario-traceability-under-review) depends on this contract but stays under review independently.

## Offline adapters

- **Stryker Mutation JSON (`ata evidence-from-stryker <strykerReport> --review <v2ReviewJson> [--output <path>]`):** converts an existing Stryker mutation-testing JSON report into a `mutation` evidence envelope without running Stryker or reviewed tests. Stryker test entries are mapped to schema v2 `testId` by exact relative POSIX path + registration line (falling back to unique exact name); unmatched or ambiguous entries are skipped conservatively.
- **Runtime Reports (`ata evidence-from-runtime <runtimeReport> --review <v2ReviewJson> [--output <path>]`):** converts an existing Vitest (`--reporter=json`), Jest (`--json`), Playwright JSON (`suites`), or JUnit XML (`<testcase>`) report into a `runtime` evidence envelope (`runtime.test_passed`, `runtime.test_failed`, `runtime.test_skipped`) without executing tests. Entries are mapped to schema v2 `testId` by relative POSIX path + line (falling back to unique exact title); unmatched or ambiguous entries are skipped conservatively.
