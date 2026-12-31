<div align="right"><strong>English</strong> · <a href="./zh/benchmark-coverage.md">简体中文</a></div>

# Benchmark fixture evidence

The [version 2 manifest](../benchmarks/manifest.json) lists source paths, audit types, expected rule/classification/test-owner identities, optional evidence offsets and explicit non-triggers. The [coverage check](../tests/core/benchmark-coverage.test.ts) requires positive evidence for every catalog outcome and a non-trigger for every rule ID. Running the benchmark also checks the actual findings against each declaration.

```bash
npm run benchmark
```

The fixtures are read as source and are never executed. The original 12 fixture groups remain in the manifest. The [regression corpus](./regression-corpus.md) adds 17 further groups. The following hand-authored synthetic sources add focused evidence for TASK-021. Their expected results are declared in the manifest.

| Source                                                                | Expected finding    | Purpose                                             |
| --------------------------------------------------------------------- | ------------------- | --------------------------------------------------- |
| [Unit absence](../benchmarks/v1/unit-absence.test.ts)                 | UT001 / FAKE        | Action without a recognized assertion               |
| [Unit opaque callback](../benchmarks/v1/unit-opaque.test.ts)          | UT001 / WEAK        | Assertion execution is uncertain                    |
| [Unit identity](../benchmarks/v1/unit-identity.test.ts)               | UT003 / FAKE        | Identical expressions                               |
| [Unit truthiness](../benchmarks/v1/unit-truthy.test.ts)               | UT004 / WEAK        | Truthiness-only assertion                           |
| [Unit catch](../benchmarks/v1/unit-catch.test.ts)                     | UT008 / FAKE        | Direct assertion failure is caught                  |
| [Unit uncertain catch](../benchmarks/v1/unit-uncertain-catch.test.ts) | UT008 / WEAK        | The caught operation has uncertain failure evidence |
| [API status](../benchmarks/v1/api-status.test.ts)                     | API001 / WEAK       | Response status only                                |
| [E2E absence](../benchmarks/v1/e2e-absence.e2e.ts)                    | E2E001 / FAKE       | Navigation without a recognized assertion           |
| [E2E opaque callback](../benchmarks/v1/e2e-opaque.e2e.ts)             | E2E001 / WEAK       | Assertion execution is uncertain                    |
| [E2E URL](../benchmarks/v1/e2e-url.e2e.ts)                            | E2E002 / WEAK       | URL only                                            |
| [E2E visibility](../benchmarks/v1/e2e-visible.e2e.ts)                 | E2E003 / WEAK       | Visibility only                                     |
| [E2E wait](../benchmarks/v1/e2e-wait.e2e.ts)                          | E2E004 / WEAK       | Literal timeout with awaited actions and assertions |
| [E2E catch](../benchmarks/v1/e2e-catch.e2e.ts)                        | E2E006 / FAKE       | Awaited assertion failure is caught                 |
| [Parser error](../benchmarks/v1/parser-invalid.fixture.ts)            | PARSER001 / INVALID | Intentionally invalid syntax                        |

The E2E fixtures explicitly include E2E008 and E2E009 non-triggers for awaited calls. Valid source fixtures include PARSER001 non-triggers. The invalid parser fixture is excluded from formatting because it must remain invalid.

This is fixture conformance evidence. It does not measure runtime behavior, test quality, coverage, mutation score, precision or recall. TASK-022 migrated the corpus to v2 with test ownership for non-parser findings. See the [ownership contract](./benchmark-ownership.md).
