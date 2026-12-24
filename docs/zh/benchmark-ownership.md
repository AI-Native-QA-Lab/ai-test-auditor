<div align="right"><a href="../benchmark-ownership.md">English</a> · <strong>简体中文</strong></div>

# Benchmark 归属契约

**状态为已批准并在本地实现。** TASK-022 已获批，仓库 manifest 已迁移到 version 2。[测试身份契约](./test-identity.md)定义显式选择的 Review 身份。

## Version 2

保留顶层的 `version`、`cases`，以及 version 1 用例字段 `id`、`sourcePath`、`type`、`expectedFindings` 和 `nonTriggers`。将 `version` 设为 `"2"`。非 Parser 的预期 Finding 包含 `ruleId`、`classification`、`testId`，可选从零开始的 UTF-16 `evidenceOffset`。Parser 预期仅包含 `ruleId: "PARSER001"` 和 `classification: "INVALID"`。不可触发规则继续作用于整个用例。

以 manifest 目录为身份根目录。将源码和根目录解析为真实路径，拒绝根目录外的源码。ID 与 Review v2 使用相同的相对 POSIX 路径、NUL 分隔符和注册偏移。参数化注册仍为一个静态 owner。

按多重集合比较 Finding。非 Parser 预期须匹配规则、分类和 owner。若提供证据偏移，须精确匹配。先匹配指定偏移的预期，再匹配剩余未指定偏移的预期。拒绝规则、分类、owner 和偏移均相同的重复预期。同一规则和 owner 有多项 Finding 时，要求对应预期均提供偏移，以消除通配歧义。不同 owner 可以共享证据偏移。缺失、多余和不可触发 Finding 均使该用例失败。

## 迁移与验证

- 保留 version 1 的解析、比较、输出及重复规则限制。不得为 v1 manifest 推断 owner。
- 仓库已逐用例显式迁移。从复核过的源码推导 ID，独立于实际 Benchmark 输出记录预期归属。源码变化时复核偏移。
- Benchmark 结果保留 manifest 版本。Version 2 的缺失和多余项在可用时包含 owner 与偏移。CLI 保持通过、不匹配和输入无效的现有退出语义。
- 迁移仓库 manifest 前，验证规则总数相同但 owner 错误、共享证据、同规则多项、重复、缺失、多余、Parser 诊断和不可触发项。

Version 1 消费方可继续使用 version 1 manifest。Version 2 须显式选择并更新读取器。样例源码始终仅作为静态输入，不执行。
