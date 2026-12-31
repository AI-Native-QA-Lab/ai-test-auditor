<div align="right"><strong>English</strong> · <a href="./zh/regression-corpus.md">简体中文</a></div>

# Regression corpus

The [benchmark manifest](../benchmarks/manifest.json) includes 17 source-only regression cases. Each case declares exact expected findings and explicit exclusions. [Provenance](../benchmarks/regression/provenance.json) records the related independent test, category and rationale. The fixtures are synthetic, hand-authored examples based on these regressions. The referenced tests are evidence of the analysis behavior. No fixture is imported or executed.

| Source                                                                                              | Expected findings | Purpose                                                                       |
| --------------------------------------------------------------------------------------------------- | ----------------- | ----------------------------------------------------------------------------- |
| [jest-parameterized](../benchmarks/regression/jest-parameterized.test.ts)                           | UT003 / FAKE      | Jest parameterized registration and structural equality                       |
| [vitest-conditional-registration](../benchmarks/regression/vitest-conditional-registration.test.ts) | None              | Conditional registration with a meaningful assertion                          |
| [node-native-identity](../benchmarks/regression/node-native-identity.test.ts)                       | UT003 / FAKE      | Native Node assertion binding and identical expressions                       |
| [node-anonymous-literal](../benchmarks/regression/node-anonymous-literal.test.ts)                   | UT002 / FAKE      | Anonymous Node callback with a native assertion                               |
| [api-fixture-catch](../benchmarks/regression/api-fixture-catch.test.ts)                             | API010 / FAKE     | Awaited Playwright request fixture with an empty catch                        |
| [api-ordinary-object](../benchmarks/regression/api-ordinary-object.test.ts)                         | None              | An ordinary object named request is not a supported API client                |
| [page-object](../benchmarks/regression/page-object.e2e.ts)                                          | None              | Page object with a separate observable assertion and stable role locator      |
| [locator-alias](../benchmarks/regression/locator-alias.e2e.ts)                                      | E2E005 / WEAK     | Page-derived locator alias preserves selector evidence                        |
| [local-helper](../benchmarks/regression/local-helper.test.ts)                                       | UT003 / FAKE      | A called same-scope helper contributes assertion evidence                     |
| [imported-helper](../benchmarks/regression/imported-helper.test.ts)                                 | UT001 / WEAK      | Imported helper behavior remains uncertain                                    |
| [conditional-assertion](../benchmarks/regression/conditional-assertion.e2e.ts)                      | E2E007 / WEAK     | Conditional and unconditional Playwright assertions remain distinct           |
| [awaited-promise](../benchmarks/regression/awaited-promise.test.ts)                                 | UT003 / FAKE      | An awaited known promise chain contributes assertion evidence                 |
| [fixture-request](../benchmarks/regression/fixture-request.e2e.ts)                                  | None              | Awaited fixture use with a stable locator and observable assertion            |
| [unreachable-catch](../benchmarks/regression/unreachable-catch.test.ts)                             | UT008 / WEAK      | Unreachable assertions cannot establish a swallowed failure                   |
| [unawaited-promise-catch](../benchmarks/regression/unawaited-promise-catch.test.ts)                 | UT008 / WEAK      | An unawaited asynchronous matcher cannot establish synchronous catch evidence |
| [shared-assertion](../benchmarks/regression/shared-assertion.test.ts)                               | None              | Two tests call a shared assertion helper.                                     |
| [shared-fake-assertion](../benchmarks/regression/shared-fake-assertion.test.ts)                     | UT002 / FAKE × 2  | Two owners share the same helper evidence                                     |

Run `npm run benchmark` for the full manifest. The [corpus test](../tests/core/regression-corpus.test.ts) verifies the case list, provenance references, exclusions and benchmark results. The corpus tests static conformance only.
