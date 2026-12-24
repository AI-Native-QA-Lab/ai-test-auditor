<div align="right"><strong>English</strong> · <a href="./zh/performance-baseline.md">简体中文</a></div>

# Analysis performance baseline

TASK-013 measures synthetic source-only audits before parsed-file reuse. The [raw measurements](../benchmarks/performance/baseline-2026-12-20.json) record the environment, source bytes, file counts, repetitions and individual samples. Timings are machine-dependent and set no release threshold.

## Reproduce

```bash
npm run build
node benchmarks/performance/run.mjs --repetitions 1 --timeout-ms 300000 --output /tmp/ata-performance.json
```

The defaults cover 100, 200, 400 and 1,000 callbacks in four workloads. Single-file places callbacks in one file. Multi-file distributes them over up to ten files. Helper-chain calls three shared local helpers. Complex-matcher uses repeated calls with object and array arguments. Source files are generated in a temporary directory and inspected statically.

Use `--sizes 10,100 --kinds single-file,multi-file --repetitions 3` for a smaller repeated run. A worker timeout or output mismatch is recorded as `FAIL` and makes the command exit nonzero. Large helper-chain cases can take several minutes.

## Measurement method

Each sample uses two fresh Node processes. The unmodified build supplies elapsed time and peak resident memory in KiB. The elapsed interval covers `auditPath` after module loading. Peak RSS includes process startup and module loading. The second process runs an instrumented temporary copy of the build and records source-file creations, calls to `visitExecutableNodes`, and entries to its node visitor. Visitor entries include early returns for already visited functions. Other TypeScript traversals are outside this counter. The two results must have identical normalized JSON digests and the expected callback count.

Instrumentation has overhead, so its elapsed time and memory are recorded separately. A single repetition establishes an initial observation and cannot characterize variability. Re-run with more repetitions and comparable hardware before drawing performance conclusions. No reviewed source is imported or executed.

## Parsed-source reuse

The [follow-up measurements](../benchmarks/performance/after-ast-reuse-2026-12-20.json) record one main AST creation per file across all 16 workloads. The [corpus regression](../tests/core/parsed-source-reuse.test.ts) compares complete public results with and without the reused AST. Files are evaluated sequentially to limit retained AST references.

At 1,000 callbacks, the single-sample observations were as follows.

| Workload        | AST creations before / after | Time before / after (ms) | Peak RSS before / after (MiB) |
| --------------- | ---------------------------: | -----------------------: | ----------------------------: |
| Single-file     |                    1,001 / 1 |      9,640.55 / 6,664.79 |                 206.4 / 148.8 |
| Multi-file      |                   1,010 / 10 |        1,002.12 / 649.44 |                 171.1 / 144.5 |
| Helper-chain    |                    1,001 / 1 |    55,789.24 / 52,815.85 |                 279.5 / 160.2 |
| Complex-matcher |                    1,001 / 1 |    22,188.39 / 17,270.10 |                 216.1 / 155.3 |

The follow-up also includes a reachability traversal correction made after the baseline. The timings therefore describe the combined changes. Each run checks instrumented output against its own plain build. The corpus regression checks AST reuse separately.

## Per-test fact reuse

The [second follow-up](../benchmarks/performance/after-test-facts-2026-12-20.json) records all 16 workloads after TASK-015. Traversals are cached only during one test evaluation and separately for different traversal options. The [regression](../tests/core/test-analysis-facts.test.ts) compares cached and direct traversal results across callback and framework options.

The single-sample observations at 1,000 callbacks are shown below.

| Workload        | Traversals before / after | Time before / after (ms) | Peak RSS before / after (MiB) |
| --------------- | ------------------------: | -----------------------: | ----------------------------: |
| Single-file     |            18,000 / 2,000 |        6,664.79 / 749.37 |                 148.8 / 151.7 |
| Multi-file      |            18,000 / 2,000 |          649.44 / 113.26 |                 144.5 / 160.6 |
| Helper-chain    |            18,000 / 2,000 |     52,815.85 / 5,716.94 |                 160.2 / 162.4 |
| Complex-matcher |            18,000 / 2,000 |     17,270.10 / 2,099.87 |                 155.3 / 156.0 |

These measurements compare TASK-014 with TASK-015 on the same machine. Peak RSS includes process startup and can vary between runs. The follow-up does not establish a memory or timing threshold.

## Changed-file selection

Run `node benchmarks/performance/selection.mjs --files 2000 --changed 100 --repetitions 5` after building. The script creates and removes its own temporary Git repository. It compares both scan orders and both membership implementations, checking identical selected paths. The [recorded samples](../benchmarks/performance/selection-2026-12-20.json) have median scan-first and selection-first times of 47.03 ms and 46.20 ms. Membership medians were 0.18 ms for array lookup and 0.05 ms for a Set. The scan order remains unchanged because this sample does not establish a useful benefit and existing error ordering is preserved.
