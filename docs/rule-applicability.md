<div align="right"><strong>English</strong> · <a href="./zh/rule-applicability.md">简体中文</a></div>

# Rule applicability review

TASK-011 reviews the current execution rules and TASK-019 records the automatic-domain decision below. The review changes no defaults, rule IDs or public results. Changes to shared execution or defaults require design approval.

## Current routing

`--type auto` uses the extracted type. Playwright registrations currently default to `e2e` when the file framework is Playwright, and other files generally remain `unknown`. An explicit `unit`, `api` or `e2e` overrides the extracted type. Unit rules also run for `unknown` when the framework is not Playwright. API and E2E rules require their respective types. Parser diagnostics apply to every selected file independently of type.

Framework recognition and source evidence remain separate checks. Jest, Vitest and Node tests can use statically bound Node assertions. Playwright fixture evidence requires a Playwright registration. The file framework is currently inferred from the first supported runtime import, which can affect mixed-framework files.

## Catalog matrix

| Rule      | Current domain | Required source evidence                                                                                           |
| --------- | -------------- | ------------------------------------------------------------------------------------------------------------------ |
| UT001     | Unit           | No recognized assertion, with opaque or imported helper evidence downgraded to WEAK                                |
| UT002     | Unit           | Positive equality of identical primitive literals                                                                  |
| UT003     | Unit           | Positive equality of structurally identical expressions, with potentially different evaluations downgraded to WEAK |
| UT004     | Unit           | Only existence or truthiness assertions                                                                            |
| UT008     | Unit           | Empty or console-only catch, with FAKE requiring reachable assertion failure propagation                           |
| UT011     | Unit           | Repeated calls with the same callee and structural arguments                                                       |
| UT012     | Unit           | Directly discarded expect factory                                                                                  |
| UT013     | Unit           | Direct zero-count guard and framework matcher in the same callback                                                 |
| UT014     | Unit           | Only mock interaction assertions                                                                                   |
| UT015     | Unit           | Only snapshot assertions                                                                                           |
| API001    | API            | Status-only response assertion                                                                                     |
| API002    | API            | Response body existence only                                                                                       |
| API003    | API            | Response object existence only                                                                                     |
| API004    | API            | Direct request payload echo                                                                                        |
| API005    | API            | Response property existence only                                                                                   |
| API006    | API            | Response headers only                                                                                              |
| API007    | API            | Content type metadata only                                                                                         |
| API008    | API            | Request method or URL metadata only                                                                                |
| API009    | API            | Empty response result only                                                                                         |
| API010    | API            | Reachable awaited supported request with a swallowing catch                                                        |
| E2E001    | E2E            | No recognized assertion, with opaque or imported helper evidence downgraded to WEAK                                |
| E2E002    | E2E            | URL-only assertion                                                                                                 |
| E2E003    | E2E            | Visibility-only assertion                                                                                          |
| E2E004    | E2E            | Literal fixed page delay                                                                                           |
| E2E005    | E2E            | Structurally unstable selector literal                                                                             |
| E2E006    | E2E            | Empty or console-only catch, with FAKE requiring reachable assertion failure propagation                           |
| E2E007    | E2E            | Conditional assertion                                                                                              |
| E2E008    | E2E            | Directly discarded asynchronous Playwright matcher                                                                 |
| E2E009    | E2E            | Directly discarded or unread page action                                                                           |
| E2E010    | E2E            | Empty text or attribute assertion only                                                                             |
| PARSER001 | All files      | Source parse diagnostic                                                                                            |

## Examples and proposed direction

- A Vitest callback containing only `run()` is `unknown` in auto mode and can report UT001. With `--type api`, UT001 is suppressed and the current API catalog has no general no-assertion rule.
- A Playwright callback containing only `page.goto('/')` defaults to E2E001. With `--type api`, E2E001 is suppressed. With `--type unit`, unit rules apply explicitly.
- An API response status assertion reports API001 in API mode. Forcing unit mode instead applies unit predicates. A single selected type prevents cross-domain duplicate findings, while multiple applicable rules within one domain can still report the same source.
- Parser diagnostics are file-level and remain present under each type override.

<a name="automatic-domain-decision"></a>

## Automatic domain decision

TASK-019 defers automatic API inference. Keep the existing defaults and explicit `--type` precedence. A response-shaped value or a variable named `request` alone does not establish a domain. Even a Playwright request fixture can appear in a browser journey. The existing file-level first-framework behavior remains a limitation for mixed files.

The [routing regression](../tests/core/domain-routing.test.ts) records these observed results.

| Source                                           | Current auto                               | Explicit override                                                  | Impact of a future API inference                                                     |
| ------------------------------------------------ | ------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Vitest response status assertion                 | `unknown`, no finding                      | `api` emits API001 / WEAK                                          | Could add API001 to previously unflagged tests. Status alone is ambiguous.           |
| Playwright navigation without assertions         | `e2e`, E2E001 / FAKE                       | `api` emits no finding                                             | Switching domains could remove a blocking finding.                                   |
| Awaited Playwright request in a swallowing catch | `e2e` under the current file framework     | `api` emits API010 / FAKE                                          | A request fixture provides evidence of a client, while the journey may still be E2E. |
| Local object named `request`                     | `unknown` for a Vitest file                | `api` emits no API010                                              | Name-based inference would misclassify an ordinary object.                           |
| Mixed Vitest and Playwright imports              | Both registrations use the first framework | Explicit types select their rule family; parser diagnostics remain | Per-registration framework detection would change existing findings.                 |

For a future proposal, leave ambiguous API intent unknown and preserve explicit overrides. Before enabling any default change, record source-specific positive and negative examples, before/after finding and gate counts, mixed-file handling, and a migration plan. Track an approved change as a separate implementation task with regression criteria.
