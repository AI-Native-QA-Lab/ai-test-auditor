<div align="right"><strong>English</strong> · <a href="./zh/fake-rule-review.md">简体中文</a></div>

# FAKE rule review

TASK-010 reviews the source evidence for each `FAKE` outcome. The [rule catalog](./rules.md) defines the public boundaries. The [boundary tests](../tests/core/fake-boundaries.test.ts), [request tests](../tests/core/api010.test.ts), and [rule tests](../tests/core/rule-engine.test.ts) use source snippets without executing them.

| Rule   | Decision and representative controls                                                                                                                                                                                                |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UT001  | Report a callback without a recognized assertion. Follow supported local calls and callbacks. Opaque callbacks and imported assertion-like helpers remain WEAK. The analyzer cannot identify every custom assertion.                |
| UT002  | Require positive equality and identical primitive literals. Negated, promise-modified and non-equality comparisons are excluded. A failing negative assertion is not a tautology.                                                   |
| UT003  | Require positive equality and identical structural text. Calls, property reads, fresh identities and other potentially different evaluations remain WEAK.                                                                           |
| UT008  | Require a reachable synchronous assertion or directly awaited asynchronous assertion whose failure can reach the catch. Nested catches, visible abrupt control flow in finally and unawaited promises leave the result WEAK.        |
| UT012  | Report directly discarded expect factories, including explicit void. Assigned, passed and returned factories can be used elsewhere. Returned local poll factories are checked against known call sites.                             |
| UT013  | Require a direct zero-count guard and a direct framework matcher in the same callback. Conditional matchers and Node native assertions do not establish the contradiction.                                                          |
| API010 | Require a reachable awaited request from a Playwright registration fixture or imported axios client. Exclude shadowing, visible method replacement, unawaited requests, rethrows and finally blocks that may override control flow. |
| E2E001 | Report a journey without a recognized assertion. Opaque callbacks and imported assertion-like helpers remain WEAK. Custom behavior outside the supported forms remains uncertain.                                                   |
| E2E006 | Require an assertion failure that can reach an empty or console-only catch. Async matchers must be directly awaited. Uncertain propagation remains WEAK.                                                                            |
| E2E008 | Report direct discarded asynchronous Playwright matchers, including void. Awaited, returned, wrapped and synchronous matchers are excluded. Arbitrary promise consumers are not analyzed.                                           |

The analysis skips literal boolean branches that cannot run and statements after a direct return, throw, break or continue. It does not prove that every other branch runs or that an unflagged test is strong. The [catalog output test](../tests/core/catalog-outputs.test.ts) compares observed tuples with all declared outcomes, including parser diagnostics.
