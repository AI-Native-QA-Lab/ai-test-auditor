<div align="right"><strong>English</strong> · <a href="./zh/test-identity.md">简体中文</a></div>

# Test identity contract proposal

**Status: approved and implemented locally as opt-in v2.** The TASK-002 identity contract received independent approval and TASK-003 implements it locally. Per the 2026-12-31 revised release plan, standalone v1.2.2 is folded into v1.3. See the [roadmap](./roadmap.md#task-031).

## Evidence and limits

Version 1 records the callback start line and source and places findings at the evidence line. Two callbacks can start on the same line. A named callback or helper can be outside the registration location. The snapshot omits the call graph, so it cannot always recover the owner. The [TASK-031 counterexample](./roadmap.md#task-031) swaps two helper bodies at the same line: the v1 tests, findings and summary are identical, while the owner of UT002 changes from `a` to `b`.

Callbacks with findings inside their nonoverlapping line ranges can be represented by v1. Same-line callbacks and evidence outside those ranges cannot in general be represented. The v1 Decision/Gate validator accepts a non-parser finding only when its file and line match exactly one test record's source range. Zero or multiple matches are invalid and return exit code `2`; the validator does not guess an owner. A v1 snapshot still cannot establish call-graph provenance.

## Identity and associations

- One test record represents one static registration call, including a parameterized call. It does not represent runtime instances. The registration location, callback location and evidence location are distinct.
- Require an explicit identity root for v2. Resolve the root and source paths to real paths; reject sources outside the root. Hash the root relative POSIX path, a NUL separator and the decimal UTF-16 start offset of the registration call using SHA-256. Represent the lowercase hex digest as `testId`. Reject duplicate IDs. Preserve the registration location and callback location in the record.
- IDs are deterministic for the same root, path and source. Edits before the registration, moves and changes of root may change IDs. Repeated names and shared callbacks have distinct registration offsets. Suite names are display context, not identity.
- Each non-parser finding carries `testId` and the evidence file and UTF-16 start offset in addition to its source line. Emit one association per owning test for shared evidence. Deduplicate within an owner by rule ID, outcome tuple and evidence location, including the offset. Sort by registration path and offset, then evidence path, offset and rule ID. Parser diagnostics remain separate and have no test owner.
- Validate unique test IDs, known owners, valid catalog outcomes and parser associations. Multiple findings may reference one test. Classify each owner once by existing precedence; compute FTR from assessed items including parser diagnostics, and Trust Score per emitted finding. Keep the formulas unchanged.

The opt-in CLI is `review --format json --schema-version 2 --identity-root <dir>`. HTML also supports explicit v2 and displays local source excerpts. The review result declares `schemaVersion: "2"`; its projected envelope declares `version: "2"`. Test records add `testId`, `relativeFilePath`, `registrationOffset` and `callbackOffset`; non-parser findings add `testId` and `evidenceOffset`. Offsets are zero based UTF-16 positions in the source file. Existing location fields remain available. The root is used to derive the relative path; readers validate the ID against that path and offset without accessing the filesystem.

## Examples and scoring

| Source pattern                                  | Version 1 evidence                                                                                                                                | Proposed version 2 evidence                           |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| One test with one UT002                         | One FAKE test, one finding, FTR 100%, score 75                                                                                                    | Same counts and score; finding names its owner        |
| Two tests, one calls a helper containing UT002  | One FAKE and one UNASSESSED, one finding, FTR 100%, score 75. The finding is outside the test range and decision validation rejects this example. | One FAKE owner and one finding, FTR 100%, score 75    |
| Two tests call the same helper containing UT002 | Two FAKE tests, two findings, FTR 100%, score 50. Decision validation rejects this example and location alone cannot recover ownership.           | Two FAKE owners, two associations, FTR 100%, score 50 |

These are isolated examples without other findings or parser diagnostics. The score is a heuristic, and an unflagged test remains UNASSESSED.

## Migration decision

Adding fields to v1 envelopes would fail their strict readers. Inferring ownership from v1 locations loses information in the counterexample. The approved migration uses an explicit v2 projection with v1 remaining the default. Consumers opt in after updating their readers.

| Consumer                              | Proposed behavior                                                                                                                                                                                                                          |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Existing review JSON and v1 envelopes | Keep their shape and strict validation. Do not infer owners or accept an ambiguous snapshot by guessing.                                                                                                                                   |
| Opt-in v2 review and envelope         | Add an explicit version selection and identity root. Include IDs and associations. Reject missing or duplicate IDs and invalid owner references.                                                                                           |
| Decision and gate                     | Read the declared envelope version. Validate v2 associations directly. For v1, require exactly one test line-range match per non-parser finding and reject zero or multiple matches. Keep FAKE-only gate semantics. Invalid input exits 2. |
| Reference workflows                   | The local reference workflows use v2 with projection and reader regression tests. Existing consumers may continue using v1.                                                                                                                |
| v1.2.2 release                        | Record the unresolved cases. On 2026-12-31 the release plan was revised: no standalone v1.2.2 release; all fixes fold into v1.3, where opt-in v2 passes the full contract.                                                                 |

Approval covered field names, root and path rules, version selection and scoring examples. TASK-031 records the v1 same-line and out-of-range cases that now fail closed; per the 2026-12-31 revised release plan they no longer block a standalone v1.2.2 release because v1.2.2 is folded into v1.3.
