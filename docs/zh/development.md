<div align="right"><a href="../development.md">English</a> · <strong>简体中文</strong></div>

# 开发指南

## 前置条件

- Node.js 20+
- npm

```bash
npm install
```

## 日常流程

1. 阅读 `AGENTS.md`、受影响源码和现有测试。
2. 对每个新功能、缺陷修复、重构或行为变更，先写一个聚焦测试，并运行确认预期 RED 失败。
3. 实现最小改动，重新运行聚焦测试直至 GREEN；只允许在测试保持绿色时重构。
4. 公共行为变化时同步英文、中文文档和 Skill 参考资料；双语公开标记 guard 会对比共享 rule ID/分类、退出码行和关键公开选项。
5. 将关键决定、范围、验证记录在中文[实施经验](../history/implementation-notes.md)。

## 命令

```bash
npm test                    # 全量 Vitest 契约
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

`npm run format` 会改写文件；验证使用 `format:check`。生成的 `dist/` 被忽略；CLI 检查前应重建。
`vitest.config.ts` 将本地测试发现限制为 `tests/**/*.test.ts`，并排除托管的 `.worktrees/**`；benchmark 源码仍是静态 fixture，不会作为测试执行。

复现尚未解决的 v1 归属限制：先运行 `npm run build`，再运行 `node tests/reproductions/ownership.mjs`。此纯源码检查会输出 review、decision 和 gate 的退出码，当前因未解决的案例返回 `1`。

v1.2 目录目标是 10 条 Unit、10 条 API、10 条 E2E 规则，另有 Parser。`npm run benchmark` 只报告 fixture 一致性。

## 规则实现清单

- [ ] 覆盖正例和反例源码。
- [ ] 实现前已观察到测试失败。
- [ ] 规则仅限定在确定性 AST 模式。
- [ ] Finding 信息和修复建议有明确边界。
- [ ] 规则目录、中英文目录、README 表、Skill 参考和 benchmark fixture 保持准确。

## 不可协商的 TDD 要求

- 在对应失败测试前，不得先写生产行为代码。
- 关键改动须在过程记录中保留聚焦 RED 与 GREEN 命令。
- 关键行为变更必须在发布验证前记录已观察到的聚焦 RED 与 GREEN 命令。
- 若测试在预期行为存在前已通过，它不是有效 RED 证据；实现前先修正测试。

## CI

GitHub workflow 在 Node 20 下运行 test、lint、typecheck、format check、build 和 `npm run benchmark`。它不把 benchmark 源码当作被执行测试，也不作外部发布决策。

`audit-reference.yml` 是独立示例：`pull_request` 使用 base SHA，手动运行需要 `base-ref`，两份 JSON 工件写入 GitHub Job Summary，且不创建 PR 评论。
