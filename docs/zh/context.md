<div align="right"><a href="../context.md">English</a> · <strong>简体中文</strong></div>

# 项目上下文

## 目的与 v1.2.1 基线

AI Test Auditor 是用于识别无效 JavaScript 与 TypeScript 测试的确定性、纯源码静态分析器。v1.2.1 是当前稳定发布版本：它包含 advisory workflow 的 CI 修复，同时显式门禁仍只阻断确定性的 `FAKE`，未标记测试绝不等于强测试。

## 当前能力地图

CLI 支持源码审计、变更文件选择、建议性策略、基线比较、建议性决策投影和严格的仅 `FAKE` 门禁。规则语义见[规则目录](./rules.md)，公开行为见[需求文档](./requirements.md)。

v1.2 静态目录包含 10 条 Unit、10 条 API、10 条 E2E 和 1 条 Parser 规则。`ata benchmark` 只校验版本化源码 fixture，不执行它们。`--locale` 本地化人类可读的 text 与 HTML，JSON 保持 schema 兼容。

## 不可突破的分析边界

项目不 import、执行或评估被审计源码。`FAKE` 是确定性证据，`WEAK` 是不阻断的上下文提示，`UNASSESSED` 不等于 `STRONG`。FTR 和 Trust Score 仅用于排序，不是运行时质量或发布结论。

## 命令与契约入口

通过显式本地路径使用 `ata review`、`ata decision` 和 `ata gate`。有效静态审计/门禁结果使用 `0`、`1`、`2` 退出码；命令契约见根目录 [README](../../README_ZH.md) 与[架构设计](./architecture.md)。

## 文档地图

项目文档保持中英文： [迭代计划](./roadmap.md)、[开发指南](./development.md)、[项目上下文](./context.md) 与根目录 README。中文[历史文档](../history/product-evolution.md)保存已完成版本的决策与实施经验。

## 后续迭代入口

[迭代计划](./roadmap.md)是未来工作的唯一详细来源，GitHub Project 跟踪执行状态。v1.2.2 优先处理兼容的安全与正确性修复。v1.3 涵盖测试归属、分析性能和验证体系。v1.5 及之后的工作（包括保留的[可选 AI 辅助设计](../superpowers/specs/2026-09-08-optional-ai-assist-design.md)）在实施前仍需独立批准。

本地实现提供显式 opt-in 的 [v2 测试身份](./test-identity.md)和 [Benchmark 归属](./benchmark-ownership.md)。默认 Review JSON 保留 v1 字段结构；v1 Decision/Gate 会拒绝无法匹配或匹配多条测试行范围的非 Parser finding。按 2026-12-31 修订的发布计划，不单独发布 v1.2.2，相关修复已合并进 v1.3，TASK-030/TASK-031 已在本地收口（尚未正式发布）。

## 验证与维护

修改行为前阅读 `AGENTS.md`、受影响规则和测试。公开项目文档保持中英文同步，过程证据记录在中文历史实施经验中，交付前运行文档化的本地验证门禁。
