<div align="right"><strong>English</strong> · <a href="./zh/development.md">简体中文</a></div>

# Development Guide

## Prerequisites

- Node.js 20+
- npm

```bash
npm install
```

## Daily workflow

1. Read `AGENTS.md`, the affected source, and its current test.
2. For every feature, bug fix, refactor, or behavior change, write one focused test and run it to confirm the expected RED failure.
3. Implement the narrowest change, rerun the focused test until GREEN, and refactor only while the suite remains green.
4. Update English and Chinese docs plus Skill references when public behavior changes; the bilingual public-marker guard compares shared rule IDs/classifications, exit-code rows, and key public options.
5. Record material choices, scope, and validation in the Chinese [implementation notes](./history/implementation-notes.md).

## Commands

```bash
npm test                    # all Vitest contracts
npm test -- tests/core/rule-engine.test.ts
npm run lint
npm run typecheck
npm run format:check
npm run build
npm run benchmark
node dist/cli.js review benchmarks --format json
node dist/cli.js review . --changed-since HEAD
git diff --check
```

`npm run format` modifies files; use `format:check` for verification. The generated `dist/` output is ignored and should be rebuilt for CLI checks.
`vitest.config.ts` limits local test discovery to `tests/**/*.test.ts` and excludes managed `.worktrees/**`; benchmark source remains a static fixture, not an executed test.

To reproduce the open v1 ownership limitations, run `npm run build` followed by `node tests/reproductions/ownership.mjs`. This source-only check currently exits `1` for unresolved cases and prints the review, decision and gate exit codes.

The v1.2 catalog target is 10 Unit, 10 API, and 10 E2E rules plus Parser. `npm run benchmark` reports fixture conformance only.

## Rule implementation checklist

- [ ] Positive and negative source snippets are covered by tests.
- [ ] Test failure was observed before implementation.
- [ ] Rule is confined to a deterministic AST pattern.
- [ ] Finding includes scope-bounded message and remediation.
- [ ] Rule catalog, Chinese catalog, README table, Skill reference, and benchmark fixtures remain accurate.

## TDD non-negotiables

- Do not write production behavior before its failing test.
- Record the focused RED and GREEN commands in the process record for material changes.
- Before release validation, material behavior changes require recorded, observed focused RED and GREEN commands.
- A test that passes before the intended behavior exists is not valid RED evidence; correct the test before implementation.

## CI

The GitHub workflow runs test, lint, typecheck, format check, build and `npm run benchmark` under Node 20. It does not run reviewed benchmark sources as tests and does not make an external release decision.

`audit-reference.yml` is a separate example: `pull_request` uses its base SHA, manual runs require `base-ref`, and both JSON artifacts are written to the GitHub Job Summary without PR comments.
