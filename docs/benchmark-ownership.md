<div align="right"><strong>English</strong> · <a href="./zh/benchmark-ownership.md">简体中文</a></div>

# Benchmark ownership contract

**Status: approved and implemented locally.** TASK-022 was approved and the repository manifest has migrated to version 2. The [test identity contract](./test-identity.md) defines the opt-in review identity.

## Version 2

Keep the top-level `version` and `cases`, and the version 1 case fields `id`, `sourcePath`, `type`, `expectedFindings` and `nonTriggers`. Set `version` to `"2"`. A non-parser expected finding contains `ruleId`, `classification`, and `testId`, with an optional zero-based UTF-16 `evidenceOffset`. A parser expectation contains only `ruleId: "PARSER001"` and `classification: "INVALID"`. Non-triggers continue to apply to the entire case.

Use the manifest directory as the identity root. Resolve source paths and the root to real paths and reject sources outside the root. IDs use the same root-relative POSIX path, NUL separator and registration offset as review v2. A parameterized registration remains one static owner.

Compare findings as multisets. A non-parser expectation must match the rule, classification and owner. When an evidence offset is present, it must match exactly. Compare offset-specific expectations first, then any remaining offset-free expectation. Reject duplicate expectations with the same rule, classification, owner and offset. If multiple findings share a rule and owner, require offsets on all corresponding expectations to avoid an ambiguous wildcard. Distinct owners may share an evidence offset. Missing, extra and non-trigger findings fail the case.

## Migration and validation

- Keep version 1 parsing, comparison, output and duplicate-rule restrictions unchanged. Do not infer owners for v1 manifests.
- The repository cases were migrated explicitly. Derive IDs from reviewed source and record expected ownership independently of actual benchmark output. Review any changed offsets when source changes.
- Expose the manifest version in benchmark results. Version 2 results include owner and offset when available in missing and unexpected findings. The CLI keeps its existing pass, mismatch and invalid-input exit semantics.
- Test wrong-owner assignments with unchanged aggregate rule IDs, shared evidence, multiple findings from one rule, duplicates, missing and unexpected findings, parser diagnostics and non-triggers before migrating the repository manifest.

A version 1 consumer can continue using a version 1 manifest. Version 2 is an explicit opt-in and requires an updated reader. Fixture source remains static input and is never executed.
