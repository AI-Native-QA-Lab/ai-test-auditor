<div align="right"><a href="../roadmap.md">English</a> · <strong>简体中文</strong></div>

# 迭代计划

## 当前基线

v1.2.1 是当前稳定发布版本。它以确定性、纯源码方式审计 JavaScript 与 TypeScript 测试，并提供显式 opt-in 的仅 `FAKE` 策略门禁；v1.2.1 还修正了 advisory GitHub Actions workflow 的退出语义。发布版本号不证明该版本的所有计划已完成；审计或门禁通过也不证明测试很强。

## 已交付演进

| 范围        | 已交付结果                                                                            |
| ----------- | ------------------------------------------------------------------------------------- |
| v0.1–v0.3   | AST 提取、确定性规则、CLI 报告和离线证据契约。                                        |
| v0.4–v0.5   | 变异证据输入、Unit/API/E2E 规则扩展和变更文件选择。                                   |
| v0.6–v0.9   | 建议性策略、基线、决策投影和最小权限 GitHub Actions 参考工作流。                      |
| v1.0        | 显式 opt-in 的仅 `FAKE` 门禁，具有稳定的 `0`/`1`/`2` 失败语义。                       |
| v1.1–v1.1.1 | 离线 HTML 报告可用性、本地化、稳定输出路径和按框架的静态范围汇总。                    |
| v1.2.0      | 静态审计规则补全、版本化 benchmark corpus、配置加固和可复现验证。                     |
| v1.2.1      | advisory GitHub Actions workflow 退出语义与 CI 契约修复；其中的静态发现项保持不阻断。 |

已完成版本的决策理由见中文[历史文档](../history/product-evolution.md)。

## 路线图与 GitHub Project 的协作方式

本文件是详细计划来源。[AI Test Auditor Roadmap GitHub Project](https://github.com/users/naodeng/projects/3) 是执行视图：每张卡关联一个路线图版本，写清范围、非目标、验收证据、需更新文档和验证命令。Project 卡不是交付声明。

使用字段：`Work type`（`Epic`、`Design`、`Implementation`、`Documentation`、`Validation`）、`Roadmap version`、`Roadmap status`（`Backlog`、`Ready for design`、`In progress`、`Blocked`、`Done`）、`Evidence status`（`Not started`、`Design approved`、`Validated`、`Blocked`）和 `Risk`（`Low`、`Medium`、`High`）。没有已记录的验证证据，不得把卡片移到 `Done`。

## v1.2：静态审计增强、补全与证据质量

因 `v1.1`/`v1.1.1` 版本号已经使用，`v1.2.0` 完成了未完成的 v1.1 基础目标，同时增强现有审计和报告能力。它保持纯源码：不执行运行时、不访问网络、不做语义推断，也不因测试未被标记而推导 `STRONG`。

### 需要增强的规则基线

| 审计类型 | 当前已实现规则                                   | v1.2 方向                                                                                                   |
| -------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| Unit     | 10 条：`UT001`–`UT004`、`UT008`、`UT011`–`UT015` | 已交付裸 expect、矛盾断言计数、仅 mock 交互和仅 snapshot 断言等保守源码模式，并有反例控制。                 |
| API      | 10 条：`API001`–`API010`                         | 已交付响应元数据、请求回显、空结果和吞掉请求错误等有边界检查；依赖上下文的情形保持 `WEAK`。                 |
| E2E      | 10 条：`E2E001`–`E2E010`                         | 已交付 selector、吞掉错误、条件断言、await、page action 和空结果等有边界检查；依赖上下文的情形保持 `WEAK`。 |
| Parser   | 1 条：`PARSER001`                                | 保持仅报告源码语法的含义，并与运行时有效性严格分离。                                                        |

上表是当前规则清单，不是质量评分，也不承诺固定的规则总数。每条新增规则均需经过设计审查、聚焦 RED/GREEN、代表性不可触发样例、benchmark 标签、规则目录更新和中英文文档同步。

当前目录包含 10 条 Unit、10 条 API 和 10 条 E2E 规则。稳定版 v1.2.1 的 manifest 使用 version `1`。本地工作区已迁移到 version `2`，保留 v1 读取。`ata benchmark`（也由 `npm run benchmark` 调用）通过 43 个样例组比对精确的 finding/classification 身份，并包含明确的不可触发项。31 个目录 ID 及其声明结果均有正向和反向样例证据。见[样例证据](./benchmark-coverage.md)。benchmark 输出只表示样例一致性，不是运行时质量、覆盖率、mutation、precision、recall 或发布证据。

### v1.2 Project 卡片

| 卡片                                            | 类型                    | 范围与完成证据                                                                                                                                                                             |
| ----------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `v1.2 / Rule inventory and public contract`     | Documentation           | 对齐 `Finding`、`Rule`、JSON 输出、CLI help、规则目录和双语 Skill 资产；任何 schema/CLI 兼容性变化均须有明确迁移决定和回归覆盖。                                                           |
| `v1.2 / Unit audit enhancement`                 | Design + Implementation | 经 false-positive 审查后选择保守的 Unit 模式；保留 `FAKE` 的确定性要求，并提供聚焦正反例测试。                                                                                             |
| `v1.2 / API audit enhancement`                  | Design + Implementation | 只实现静态可见且排除条件明确的 API 模式；不得声称 endpoint、schema 或 business state 已被执行或理解。                                                                                      |
| `v1.2 / E2E audit enhancement`                  | Design + Implementation | 实现 selector 稳定性、吞掉失败、条件断言等保守源码模式；保持静态边界和报告无障碍。                                                                                                         |
| `v1.2 / Benchmark contract and corpus`          | Design + Implementation | 版本化 fixture 格式：源码、期望 finding、期望规则/分类和明确不可触发项；标签不符或出现非预期 finding 必须确定性失败。                                                                      |
| `v1.2 / Configuration and reporter enhancement` | Implementation          | 加固既有 policy、baseline、mutation-report、output、locale、changed-file 输入；增强离线报告导航、筛选、空/错误状态和纯源码说明，不能改变原始 JSON/静态语义。                               |
| `v1.2 / Reproducible validation`                | Validation              | 对材料行为变更记录 RED/GREEN，运行文档化本地门禁和 benchmark 命令。benchmark 仅报告 fixture 一致性；除非另有获批度量设计，不得称为运行时质量、覆盖率、mutation 得分、Precision 或 Recall。 |

**退出标准：** 公开契约和规则目录与实现一致；每条改动规则均有已观察的 RED/GREEN 与反例覆盖；benchmark 已版本化且可复现；报告/配置明确静态边界；中英文公开文档同步；`0`/`1`/`2` 语义与仅 `FAKE` 门禁不变。

## v1.2.2 与 v1.3 优化计划

以下为本次审查提出的待执行计划。v1.2.2 优先修复可兼容的安全与正确性问题，v1.3 承接身份契约和分析体系强化。行为变更须先观察聚焦 RED，再验证 GREEN。设计与文档任务记录评审证据。

v1.2.2 保留公开 Review JSON 字段结构和已文档化的退出码含义。Decision/Gate 会拒绝文件与行号匹配零条或多条测试记录的 v1 finding，避免接受有歧义的 envelope；但无法从字段完全相同的 v1 快照恢复 Helper owner，因此完整契约仍需明确批准的例外或修订发布计划。TASK-003 完成 v1.3 身份工作。v1.3 身份及基准格式变更已获独立批准，并定义了迁移策略。自动领域推断与基线指纹只做设计评审，获批后方可改变行为。后续适配器继续遵循 v1.5+ 审批边界。

P0 涵盖正确性、数据安全和门禁可靠性。P1 涵盖核心分析与验证改进。P2 涵盖需测量收益的优化和后续设计。依赖使用本节的任务编号。

本地实现和验证已覆盖 TASK-001 至 TASK-031。TASK-031 的兼容 v1 Decision/Gate 修复已完成：非 Parser Finding 必须按源码文件和行范围唯一匹配一个测试；匹配有歧义时返回退出码 `2`，且不改变 v1 Review JSON 结构。2026-12-31 维护者记录了 TASK-031 的修订发布计划：不单独发布 v1.2.2，将 v1.2.2 的全部修复直接合并进 v1.3，由 v1.3 的 opt-in v2 测试归属（TASK-003）通过完整契约。TASK-011 和 TASK-019 已记录[规则适用范围复核及推断延期决定](./rule-applicability.md)。[身份契约](./test-identity.md)、[Benchmark 契约](./benchmark-ownership.md)和[报告原型](./visual-report-baseline.md)已获批准。PR #19 的代码提交 `17b43c7` 已在 Node.js 20 上通过 [CI run 70](https://github.com/AI-Native-QA-Lab/ai-test-auditor/actions/runs/51536823437)、[Audit Reference run 12](https://github.com/AI-Native-QA-Lab/ai-test-auditor/actions/runs/51536823429) 和 [Audit Gate Reference run 11](https://github.com/AI-Native-QA-Lab/ai-test-auditor/actions/runs/51536823438)。文档跟进提交 `85203fc` 也已通过 [CI run 72](https://github.com/AI-Native-QA-Lab/ai-test-auditor/actions/runs/51538835785)、[Audit Reference run 13](https://github.com/AI-Native-QA-Lab/ai-test-auditor/actions/runs/51538835796) 和 [Audit Gate Reference run 12](https://github.com/AI-Native-QA-Lab/ai-test-auditor/actions/runs/51538835736)。TASK-030 已在本地完成 v1.3 版本验收收口；改动仍处于开放 PR 中，尚未发布。

### 审查发现与优化方向

- [快照校验](../../src/core/decision.ts)按文件和行号关联 finding。同行测试与共享 Helper 可能导致决策和门禁失败。TASK-002、TASK-031、TASK-003 分别负责契约、兼容修复与迁移。
- 审查发现[报告写入](../../src/cli.ts)可能覆盖输入文件。TASK-006、TASK-007 已在本地保护输入并隔离临时写入。
- 审查发现 [API010](../../src/rules/api.ts) 可能把名为 `request` 的普通对象识别成 API 客户端。本地改动收紧了接收者与 await 证据。
- 规则输出可能与目录不一致，原快照校验会接受非法组合。TASK-012、TASK-005 已在本地定义并校验合法输出。
- 自动选择目前不会推断 API 领域。TASK-011、TASK-019 已复核规则适用性并延期自动推断。
- [规则工具](../../src/rules/utils.ts)重复解析文件，测试较多时开销增长。先测量基线，再复用文件 AST 和有边界的测试事实。
- FTR 以已评估审计项为分母，包含 Parser 诊断。Trust Score 按 Finding 扣分。TASK-026 在保留公式的同时解释两种口径。
- Benchmark 的 31 个目录 ID 均有正向和不可触发样例证据。opt-in v2 归属已通过 Review 到 Decision/Gate 链路。v1 中按文件和行范围匹配不到或匹配多个测试的 Finding 会被拒绝；相同快照的共享 Helper 场景在 v1 中仍无法表达，因此不单独发布 v1.2.2，合并进 v1.3。

### 审查基线与证据边界

原始审查基于 `main` 的 `25566e3`，版本 v1.2.1。现有分层从文件扫描与筛选进入 AST 提取、规则评估、分类汇总，再输出报告、Decision 与 Gate。保留离线源码分析和各模块边界，优先修复已复现的契约问题。详见[架构文档](./architecture.md)。

| 原始审查检查 | 结果与范围                                                                                                                            |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| 本地验证     | PASS · Node.js 26，23 个测试文件、385 项测试，lint、类型、格式、构建和 12 组 Benchmark 通过。普通 Review 对含 FAKE 的样例预期返回 1。 |
| 缺陷复现     | FAIL · 同行测试和外部 Helper 归属、非法 UT002 + STRONG 校验、API010 普通对象误报、报告覆盖输入。                                      |
| 其他环境     | NOT_RUN · 原始审查未独立运行 Node.js 20 或远端 GitHub CI。                                                                            |

这些是原始审查记录。后续任务须记录各自的复现和验证证据。

v1.3 目标流程保持纯源码分析和显式的仅 `FAKE` 门禁。

```mermaid
flowchart LR
  Source[源码文件] --> File[已解析文件上下文]
  File --> Facts[每个测试的静态事实]
  Facts --> Rules[适用规则]
  Rules --> Findings[带测试身份的 finding]
  Findings --> Summary[分类与汇总]
  Summary --> Reports[报告]
  Summary --> Decision[决策与门禁]
```

v1.2.2 验收涵盖安全输出、限定 API010 证据及一致的规则与汇总校验。v1.3 验收涵盖获批的归属迁移、经测量的分析复用、发现范围诊断，以及 benchmark 和 CLI 回归证据。外部适配器和评分公式变更不在这两个版本范围内。

### 工作范围与 Epic 验收

| Epic                       | 目标版本      | 优先级 / 风险 | 任务                                                                                                       | 外部前置任务                                                                                                                                                                                                                                                                       |
| -------------------------- | ------------- | ------------- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E1 · 审计契约与门禁        | v1.2.2 / v1.3 | P0 / High     | [001](#task-001), [002](#task-002), [003](#task-003), [004](#task-004), [005](#task-005), [031](#task-031) | [TASK-012](#task-012)                                                                                                                                                                                                                                                              |
| E2 · CLI 文件安全          | v1.2.2        | P0 / High     | [006](#task-006), [007](#task-007), [008](#task-008)                                                       | 无                                                                                                                                                                                                                                                                                 |
| E3 · 规则契约与准确性      | v1.2.2 / v1.3 | P0 / High     | [009](#task-009), [010](#task-010), [011](#task-011), [012](#task-012)                                     | 无                                                                                                                                                                                                                                                                                 |
| E4 · AST 复用与性能        | v1.3          | P1 / Medium   | [013](#task-013), [014](#task-014), [015](#task-015), [016](#task-016), [017](#task-017)                   | 无                                                                                                                                                                                                                                                                                 |
| E5 · 测试发现与范围        | v1.3          | P1 / Medium   | [018](#task-018), [019](#task-019), [020](#task-020)                                                       | [TASK-011](#task-011)                                                                                                                                                                                                                                                              |
| E6 · Benchmark 与 CLI 验证 | v1.3          | P1 / Medium   | [021](#task-021), [022](#task-022), [023](#task-023), [024](#task-024), [025](#task-025)                   | [TASK-001](#task-001), [TASK-003](#task-003), [TASK-005](#task-005), [TASK-009](#task-009), [TASK-010](#task-010), [TASK-012](#task-012)                                                                                                                                           |
| E7 · 报告与基线可用性      | v1.3          | P1 / Medium   | [026](#task-026), [027](#task-027), [028](#task-028)                                                       | [TASK-003](#task-003), [TASK-004](#task-004), [TASK-020](#task-020)                                                                                                                                                                                                                |
| E8 · 文档与交付验收        | v1.3          | P1 / Medium   | [029](#task-029), [030](#task-030)                                                                         | [TASK-008](#task-008), [TASK-011](#task-011), [TASK-016](#task-016), [TASK-017](#task-017), [TASK-019](#task-019), [TASK-020](#task-020), [TASK-023](#task-023), [TASK-024](#task-024), [TASK-025](#task-025), [TASK-026](#task-026), [TASK-027](#task-027), [TASK-028](#task-028) |

- **E1** · Audit、Decision 与 Gate 的归属和汇总一致。 主要路径 `src/core/audit.ts, src/core/decision.ts, src/core/gate.ts`。
- **E2** · 路径冲突和写入失败不破坏输入文件。 主要路径 `src/cli.ts, src/core/scanner.ts`。
- **E3** · 合法输出与保守证据有文档和测试。 主要路径 `src/rules/, docs/rules.md`。
- **E4** · 经测量的复用保持 Finding 和作用域边界。 主要路径 `src/core/extractor.ts, src/rules/ast-traversal.ts`。
- **E5** · 支持的注册与范围限制可解释。 主要路径 `src/core/extractor.ts, src/core/callback-resolution.ts`。
- **E6** · 语料和 CLI 契约对不匹配报错，文档验证通过。 主要路径 `benchmarks/, tests/, .github/workflows/`。
- **E7** · 报告解释证据，基线决策保持兼容。 主要路径 `src/reporters.ts, src/core/baseline.ts`。
- **E8** · 双语文档及版本门槛与记录的证据一致。 主要路径 `docs/, README.md, test-quality-audit/`。

Epic 在其全部任务验收证据与版本决策记录齐备后关闭。跨版本 Epic 在 v1.3 收尾。

### 依赖关系与阶段排期

下表为建议工作流。任务依赖以各任务的链接为准，允许无依赖工作并行。

| 阶段     | 工作内容                    | 任务                                                                                                                                     |    粗估人日 |
| -------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------: |
| 1        | 数据保护、API010 与门禁契约 | [TASK-001](#task-001), [TASK-002](#task-002), [TASK-006](#task-006), [TASK-007](#task-007), [TASK-008](#task-008), [TASK-009](#task-009) |         5–7 |
| 2        | 身份关联、目录、校验与汇总  | [TASK-003](#task-003), [TASK-004](#task-004), [TASK-005](#task-005), [TASK-012](#task-012), [TASK-031](#task-031)                        |      5.5–10 |
| 3        | AST 复用、性能与遍历        | [TASK-013](#task-013), [TASK-014](#task-014), [TASK-015](#task-015), [TASK-016](#task-016), [TASK-017](#task-017)                        |         6–9 |
| 4        | 规则准确性、发现与范围      | [TASK-010](#task-010), [TASK-011](#task-011), [TASK-018](#task-018), [TASK-019](#task-019), [TASK-020](#task-020)                        |         5–8 |
| 5        | Benchmark、CLI 与 CI        | [TASK-021](#task-021), [TASK-022](#task-022), [TASK-023](#task-023), [TASK-024](#task-024), [TASK-025](#task-025)                        |         6–9 |
| 6        | 报告、Baseline 评审与文档   | [TASK-026](#task-026), [TASK-027](#task-027), [TASK-028](#task-028), [TASK-029](#task-029), [TASK-030](#task-030)                        |         4–7 |
| **合计** |                             | 31                                                                                                                                       | **31.5–50** |

逐任务估算合计 29–47 人日。阶段 2 在原粗估上增加 TASK-031 的暂估 0.5–2 人日，阶段合计为 31.5–50 人日。排期前复核差异，尤其是兼容路径不可行时。单位为单人有效开发人日，包含测试和必要文档，未计外部审批、评审与发布等待。

### 版本进入与退出条件

**v1.2.2 — 正确性与可靠性（合并进 v1.3）**

- [x] 使用 TASK-001 的真实复现和 TASK-002 的身份契约作为证据，记录发布决策：2026-12-31 修订发布计划，不单独发布 v1.2.2，将全部修复合并进 v1.3。
- [x] 输出路径保护与原子写入通过，输入内容和已有报告在失败时保持不变。
- [x] API010 误报反例及合法正例通过，规则目录与快照校验拒绝非法组合。
- [x] 保留公开 JSON、评分公式、退出码及仅 FAKE 阻断。无歧义场景须通过 0/1/2 契约。
- [x] TASK-031 验证可兼容修复（拒绝零条或多条 v1 行范围匹配），并记录合并进 v1.3 的修订发布计划。TASK-003 在 v1.3 通过完整契约。
- [x] 运行项目文档规定的测试、lint、类型、格式、构建和基准检查，核对双语文档。

**v1.3 — 静态分析强化**

- [x] 记录 v1.2.2 发布门槛决策（合并进 v1.3）。opt-in 身份和公开契约迁移已在实施前独立获批并完成。
- [x] 完整归属与 CLI 退出码矩阵通过，包括共享 Helper、同行测试、INVALID 和非法 Envelope。
- [x] 31 条规则具有合法输出契约，FAKE 复核完成，正反 Benchmark 完整且纳入 CI。
- [x] 文件 AST 与测试事实复用有测量证据，输出一致；记录耗时、内存与遍历计数。
- [x] 发现范围和遗漏可解释，自动领域及 Baseline 决策有记录，未批准的默认值或匹配语义保持不变。
- [x] 报告可追溯，明显 HTML 改动完成原型与同状态视觉验收。双语文档与 Project 证据一致。

v1.5 进入条件为核心任务通过或有明确批准的例外，并完成独立 Evidence Contract 设计审批。此后仍需独立评审各适配器。

### 范围边界

保持确定性、离线、纯源码分析。两个版本不执行被审计测试，不引入运行时、Mutation 或 LLM 适配器，不修改 FTR 和 Trust Score 公式。未经测量不引入工作线程池、持久缓存或独立服务。行为变更先观察聚焦 RED，再验证 GREEN。设计和文档任务记录评审证据。

### v1.2.2 — 正确性与可靠性

<a name="task-001"></a>

#### TASK-001 审计到门禁回归

- 优先级 · P0 · E1
- 类型 · Validation
- 风险 · High · 门禁回归可能误阻断或漏阻断 CI。
- 估算 · 0.5–1 人日
- 依赖 · 无

**实施内容**

- 用真实源码贯穿 Review、Envelope 投影、Decision 和 Gate，覆盖同行测试、文件内共享 Helper、命名回调和嵌套 Suite。
- 覆盖仅 WEAK、FAKE、INVALID 和 UNASSESSED。缺陷未解决时，将失败复现与正常通过的测试套件分开记录。

**验收标准**

- [x] 记录聚焦 RED 和实际退出码。无歧义的 WEAK、FAKE、INVALID 门禁分别返回 0、1、2。
- [x] 在 TASK-031、TASK-003 跟踪未解决的归属场景，修复后将复现纳入常规回归测试。

<a name="task-002"></a>

#### TASK-002 测试身份契约

- 优先级 · P0 · E1
- 类型 · Design
- 风险 · High · 公开身份变更可能破坏消费方。
- 估算 · 1 人日
- 依赖 · [TASK-001](#task-001)

**实施内容**

- 批准公开格式迁移前，评审[测试身份契约](./test-identity.md)。
- 区分注册、回调和证据位置，为重名、嵌套 Suite 和共享回调定义确定性身份。
- 区分静态参数化注册点与运行时展开实例，记录重复运行、源码编辑和文件移动后的身份稳定性边界。
- 决定共享证据与多个所属测试的关联、Finding 排序和去重方式，以及逐测试关联对 FTR 和按 Finding 扣分的 Trust Score 的影响。比较新旧汇总，保持公式不变。
- 验证 TASK-031 的反例，比较 v1 JSON 与 Envelope 迁移方案，明确哪些归属可由 v1 无损表达。

**验收标准**

- [x] 评审唯一归属与共享证据示例、评分及计数对比和版本迁移矩阵。公开格式变更须独立批准。
- [x] 记录可兼容场景及无法表达的场景。已复现的 Helper 反例需要明确批准 v1.2.2 发布例外或调整计划。TASK-003 仍须在 v1.3 完成。

<a name="task-004"></a>

#### TASK-004 统一分类与汇总

- 优先级 · P1 · E1
- 类型 · Implementation
- 风险 · Medium · 公式漂移会使快照比较失效。
- 估算 · 1 人日
- 依赖 · [TASK-001](#task-001)

**实施内容**

- 为 Audit 与快照校验提取共享的纯分类和汇总计算，保持分类优先级及公开字段。
- 将 Parser 诊断计为独立审计项，包含同一文件的多条诊断。保持 FTR 与 Trust Score 公式。

**验收标准**

- [x] 相同输入产生相同汇总，篡改计数、比率和分数会被拒绝。
- [x] 覆盖空输入、单测试多 Finding、多条 Parser 诊断及测试与诊断混合汇总。

<a name="task-005"></a>

#### TASK-005 校验静态快照

- 优先级 · P0 · E1
- 类型 · Implementation
- 风险 · High · 非法快照可能绕过或误触发门禁。
- 估算 · 1 人日
- 依赖 · [TASK-004](#task-004), [TASK-012](#task-012)

**实施内容**

- 通过目录校验规则 ID 及分类、严重度、置信度的合法组合，按快照版本校验 Parser 约束和测试关联。
- 统一 Decision 与 Gate 校验。结构合法无法证明来源或生产者真实，CI 优先使用同一任务生成的快照。

**验收标准**

- [x] 未知规则、UT002 加 STRONG、UNASSESSED Finding 和非法组合返回 2。合法多输出规则通过，仅 WEAK 的 Gate 返回 0。
- [x] 在已批准的身份契约适用范围内拒绝未知测试 ID 和非法 Parser 关联，保持仅 FAKE 阻断。

<a name="task-006"></a>

#### TASK-006 保护输入路径

- 优先级 · P0 · E2
- 类型 · Implementation
- 风险 · High · 输出冲突可能覆盖用户输入。
- 估算 · 0.5–1 人日
- 依赖 · 无

**实施内容**

- 保护显式输入与已发现的测试文件，包含被配置或变更筛选排除的文件。保护显式指定的配置、Policy、Baseline 和证据文件。
- 写入前比较解析后的路径及相关文件系统别名，回归覆盖符号链接父路径和已有文件别名。

**验收标准**

- [x] 直接、目录、筛选和别名输入冲突均返回 2，输入字节不变。无关的已有报告仍可替换。

<a name="task-007"></a>

#### TASK-007 隔离临时写入

- 优先级 · P0 · E2
- 类型 · Implementation
- 风险 · High · 写入失败可能损坏已有文件。
- 估算 · 0.5 人日
- 依赖 · [TASK-006](#task-006)

**实施内容**

- 在目标旁创建独占临时文件，写入后原子重命名，只清理本次操作创建的文件。
- 临时文件创建失败时不得删除已有文件。写入或重命名失败时保留目标。

**验收标准**

- [x] 模拟创建、写入和重命名失败，已有报告及其他临时文件保持不变。成功写入后无本次临时文件残留。

<a name="task-008"></a>

#### TASK-008 统一输入错误

- 优先级 · P1 · E2
- 类型 · Implementation
- 风险 · Medium · 输入错误可能掩盖 CLI 失败原因。
- 估算 · 0.5–1 人日
- 依赖 · [TASK-006](#task-006), [TASK-007](#task-007)

**实施内容**

- 在 CLI 边界处理可预期的读取、扫描、路径和输出错误，覆盖筛选后的文件读取，并保留配置、变更文件、Policy、Baseline 与证据输入的现有类型化错误。意外异常继续传播。
- 验证缺失或不可读输入、非法路径和报告写入失败。

**验收标准**

- [x] 可预期的输入输出错误返回 2，并提供可操作的提示。意外异常仍可见。

<a name="task-009"></a>

#### TASK-009 收紧 API010

- 优先级 · P1 · E3
- 类型 · Implementation
- 风险 · High · 误报 FAKE 可能阻断正常 CI。
- 估算 · 1–1.5 人日
- 依赖 · 无

**实施内容**

- 要求静态支持的请求接收者和方法，报告请求错误被吞前检查局部遮蔽及异步传播。
- 覆盖 await、return await、返回或未等待的 Promise、重新抛出与空 catch，提示限于源码证据。

**验收标准**

- [x] Map.clear、被遮蔽的接收者与重新抛出不会触发 API010 FAKE。已识别且被 await 的请求配合空 catch 仍触发。
- [x] 不将未等待的拒绝视为已捕获，接收者或传播证据不确定时使用 WEAK 或省略。
- [x] 排除字面量 false 条件的 `while` 循环体及 `for` 循环体/更新表达式，保留可达的 `for` 初始化和 `do...while` 首次执行。五项[循环回归](../../tests/core/api010.test.ts)覆盖这些边界；完整本地测试通过 582 项，Benchmark 通过 43/43。

<a name="task-012"></a>

#### TASK-012 声明规则合法输出

- 优先级 · P0 · E3
- 类型 · Implementation
- 风险 · High · 目录不一致可能放行非法门禁输入。
- 估算 · 1–1.5 人日
- 依赖 · 无

**实施内容**

- 按规则声明分类、严重度和置信度的全部合法组合。引擎、Policy、Decision、Benchmark 和文档检查复用目录契约。
- 明确 Parser 输出，保持 v1 Benchmark 的规则 ID 与分类投影。

**验收标准**

- [x] 全部 31 个 ID 的输出均有测试，包含 UT001 的两种组合。非法组合校验失败，中英文目录与实际输出一致。
- [x] 契约测试比较实际规则输出和目录，保持现有公开字段。

<a name="task-031"></a>

#### TASK-031 修复兼容归属缺陷

- 优先级 · P0 · E1
- 类型 · Implementation
- 风险 · High · 误判兼容性可能使门禁继续不可靠。
- 估算 · 0.5–2 人日
- 依赖 · [TASK-001](#task-001), [TASK-002](#task-002), [TASK-004](#task-004), [TASK-005](#task-005)

**实施内容**

- 仅实施可证明保持 v1 JSON 和 Envelope 语义的归属修复，记录下方共享 Helper 无法表达的反例。
- 通过真实投影、Decision 和 Gate 运行 TASK-001。拒绝匹配零条或多条测试行范围的 v1 非 Parser finding。未解决场景须取得明确发布例外或调整计划，保持严格校验。

**验收标准**

- [x] 聚焦回归覆盖可表达的 v1 路径、同行/Helper 归属拒绝和相同快照反例；记录该反例且不声称已完整修复。见 [v1 兼容回归](../../tests/core/identity-v1-compatibility.test.ts) 与 [CLI 0/1/2 矩阵](../../tests/core/cli-chain.test.ts)。
- [x] v1 Decision/Gate 会拒绝匹配零条或多条测试行范围的 finding。CLI 回归确认歧义证据返回 `2`，无歧义场景继续符合文档化的 `0`/`1`/`2` 结果。
- [x] 记录 v1 共享 Helper 无法表达归属场景的发布决策：2026-12-31 维护者修订发布计划，不单独发布 v1.2.2，将 v1.2.2 全部修复合并进 v1.3；v1.3 的 opt-in v2 归属（TASK-003）通过完整契约，v1 保留 fail-closed 歧义拒绝行为。

**v1 归属反例**

使用同一文件路径，将两个 Helper 声明保持在同一行。下方 A 版本的 UT002 属于测试 a。B 版本交换两个 Helper 的函数体，UT002 随之属于测试 b。本地静态复现得到完全相同的 v1 tests、findings 和 summary。

<!-- prettier-ignore -->
```ts
import { test, expect } from 'vitest';
function bad() { expect(1).toBe(1); } function ok() { expect(2).toBe(3); }
test('a', () => { bad(); }); test('b', () => { ok(); });
```

### v1.3 — 静态分析强化

<a name="task-003"></a>

#### TASK-003 实现测试归属

- 优先级 · P0 · E1
- 类型 · Implementation
- 风险 · High · 错误归属会影响决策与门禁。
- 估算 · 1–2 人日
- 依赖 · [TASK-001](#task-001)、[TASK-002](#task-002)，以及用于 v1 反例分析的 [TASK-031](#task-031)（按 2026-12-31 修订发布计划，不单独发布 v1.2.2，相关修复合并进 v1.3）。

**实施内容**

- 契约批准后为静态注册分配确定性 ID，将其传递到非 Parser Finding 和 Decision 索引。共享 Helper 对每个所属测试保留关联，同时保留真实源码位置。
- 按批准的迁移方案更新公开类型、JSON、Envelope 投影、参考工作流和版本化读取方。不得静默重解释 v1 或声称识别运行时参数实例。

**验收标准**

- [x] TASK-001 的归属场景贯穿 Review、Decision 和 Gate 后通过。共享 Helper 的证据归属正确，不串到其他测试。
- [x] 拒绝测试记录中缺失或重复的 ID、未知 Finding 所属测试及非法 Parser 关联。多条 Finding 可引用同一测试。验证已批准的 v1 兼容或拒绝策略。
      身份实施使用 TASK-031 的反例分析；v1.2.2 已按 2026-12-31 修订计划合并进 v1.3。

<a name="task-010"></a>

#### TASK-010 复核全部 FAKE 规则

- 优先级 · P1 · E3
- 类型 · Validation
- 风险 · Medium · 过宽的规则可能误报并阻断。
- 估算 · 2–3 人日
- 依赖 · [TASK-009](#task-009)

**实施内容**

- 复核每个 FAKE 输出的必要证据、可达性与反例，逐条记录规则决策。
- 覆盖 UT001 隐式断言、Helper 与条件调用，UT002 字面量与否定，UT003 副作用与身份，UT008 catch/finally 可达性，UT012 链式与返回 expect，UT013 断言数量，API010 请求，E2E001 自定义断言，E2E006 catch 上下文及 E2E008 Promise。

**验收标准**

- [x] 每个 FAKE 输出有代表性正反回归证据。上下文不确定时输出 WEAK 或不报告，[规则复核](./fake-rule-review.md)记录行为变化。
- [x] 四项[Helper 回调回归](../../tests/core/fake-boundaries.test.ts)排除 `return`/`throw` 后及字面量 false 分支中的参数调用，不将其计入回调执行证据。
- [x] 新增五项[回调参数写入回归](../../tests/core/fake-boundaries.test.ts)：调用前的直接、解构和条件写入保持不确定，保留调用后的写入及无关遮蔽作用域的正例。
- [x] [FAKE 边界](../../tests/core/fake-boundaries.test.ts)与 [API010](../../tests/core/api010.test.ts)新增八项空值合并回归：排除非空基本字面量后不可达的右侧，保留 `null` 右侧的断言及请求正例。
- [x] 四项表达式体箭头 Helper [回归](../../tests/core/fake-boundaries.test.ts)将参数写入检查扩展到直接/解构赋值的逗号表达式，同时保留未改写参数及调用后写入的正例。
- [x] 五项默认参数初始化器[回归](../../tests/core/fake-boundaries.test.ts)将后续参数默认值中对回调参数的直接与解构写入保持为不确定，同时保留无关默认值与回调参数自身默认值的正例。

<a name="task-011"></a>

#### TASK-011 设计规则适用范围

- 优先级 · P1 · E3
- 类型 · Design
- 风险 · Medium · 默认值变化可能改变已有 Finding。
- 估算 · 1 人日
- 依赖 · [TASK-010](#task-010)

**实施内容**

- 将 31 个目录 ID 映射到框架和领域，区分通用规则、领域规则与 Parser 诊断，评估 API、E2E 模式的无断言检测。
- 评审[现有适用矩阵](./rule-applicability.md)和类型覆盖示例。草案在推断决策前保留现有默认值。
- 变更默认值前评审重叠、重复 Finding、显式 --type 覆盖和兼容性影响。

**验收标准**

- [x] 评审完整适用矩阵及结果变化示例，共享执行和默认值保持不变。见[复核](./rule-applicability.md)。
- [x] 记录延期决定，或为获批行为变更跟踪实现、迁移和回归标准。复核决定延期变更默认值。

<a name="task-013"></a>

#### TASK-013 建立性能基线

- 优先级 · P1 · E4
- 类型 · Validation
- 风险 · Medium · 不可靠基线会误导优化。
- 估算 · 0.5–1 人日
- 依赖 · 无

**实施内容**

- 建立可复现的单文件、多文件、Helper 链和复杂 Matcher 负载，记录环境、源码规模、重复次数、耗时和峰值内存。
- 统计 AST 创建与主要遍历次数，先建立基线再决定性能门槛。

**验收标准**

- [x] 公布 100、200、400、1,000 个回调的命令与测量结果及多文件内存数据。[基线](./performance-baseline.md)中的机器相关耗时仅供参考。

<a name="task-014"></a>

#### TASK-014 复用文件 AST

- 优先级 · P1 · E4
- 类型 · Implementation
- 风险 · Medium · AST 共享可能改变提取或内存占用。
- 估算 · 1–2 人日
- 依赖 · [TASK-013](#task-013)

**实施内容**

- 通过内部分析上下文向提取器和规则评估传递已解析的 TypeScript SourceFile，不序列化 AST 对象。
- 测量 AST 生命周期，按文件处理时及时释放不再使用的引用。

**验收标准**

- [x] 对标准审计加观测，验证每个文件只进行一次主 AST 解析。与 TASK-013 比较 Finding、JSON 和内存。见[测量报告](./performance-baseline.md)。

<a name="task-015"></a>

#### TASK-015 复用测试分析事实

- 优先级 · P1 · E4
- 类型 · Implementation
- 风险 · Medium · 缓存事实可能跨回调作用域污染。
- 估算 · 2–3 人日
- 依赖 · [TASK-014](#task-014)

**实施内容**

- 复用测试级断言、Matcher、原生断言和可达调用事实，保持回调和词法作用域边界。
- 缓存只保留在当前分析生命周期。

**验收标准**

- [x] 语料输出保持一致。观测主要遍历次数，记录相对基线的耗时和内存变化。见[测量报告](./performance-baseline.md)。

<a name="task-016"></a>

#### TASK-016 整理遍历职责

- 优先级 · P1 · E4
- 类型 · Implementation
- 风险 · Medium · 遍历变更可能影响可达性证据。
- 估算 · 1–2 人日
- 依赖 · [TASK-015](#task-015)

**实施内容**

- 在现有遍历层梳理共享可达性与作用域处理，规则专属判断留在对应模块。
- 移动代码前覆盖 Helper、变量遮蔽、不透明回调与 Promise 传播。

**验收标准**

- [x] 聚焦回归通过且 Finding 不变。[架构文档](./architecture.md)记录遍历、回调执行和 Helper 可达性的职责边界。

<a name="task-017"></a>

#### TASK-017 优化变更文件筛选

- 优先级 · P2 · E4
- 类型 · Implementation
- 风险 · Low · 筛选变化需要兼容性检查。
- 估算 · 0.5–1 人日
- 依赖 · [TASK-013](#task-013)

**实施内容**

- 用 Set 匹配变更文件，测量先筛选再扫描的收益，保持仓库相对路径与忽略目录行为。
- 比较暂存、未暂存、未跟踪、重命名和删除文件，以及子目录输入与配置筛选。

**验收标准**

- [x] 各场景筛选测试保持现有行为。[测量结果](./performance-baseline.md)支持使用 Set，并保留现有扫描顺序。

<a name="task-018"></a>

#### TASK-018 支持匿名 Node 测试

- 优先级 · P1 · E5
- 类型 · Implementation
- 风险 · Medium · 注册解析可能遗漏或重复测试。
- 估算 · 1 人日
- 依赖 · 无

**实施内容**

- 支持 node:test 仅回调、带 Options、命名回调、test/it 别名及空名称注册，定义确定性的显示名和源码位置。
- 将不支持的包装函数与无法解析的回调列为反例。

**验收标准**

- [x] 支持的注册只提取一次，名称与位置稳定，包含显式空名称。未知包装函数不会被推断为测试。见[注册回归](../../tests/core/node-test-registration.test.ts)。

<a name="task-019"></a>

#### TASK-019 评审自动领域识别

- 优先级 · P1 · E5
- 类型 · Design
- 风险 · Medium · 自动默认值可能改变已有 Finding。
- 估算 · 1–2 人日
- 依赖 · [TASK-011](#task-011), [TASK-018](#task-018)

**实施内容**

- 记录 auto 现有行为，区分框架与业务领域。评估请求绑定、Response 使用、Playwright API 和混合文件。
- 明确显式 --type 的优先级与 Unknown 处理，准备兼容性示例供设计评审。

**验收标准**

- [x] 记录获批决策或明确延期，包含正例、歧义例与预期 Finding 变化。自动 API 推断延期。见[决策](./rule-applicability.md#automatic-domain-decision)。
- [x] 公开文档说明现有行为。[路由回归](../../tests/core/domain-routing.test.ts)验证覆盖与混合文件。未来获批默认变更须建立独立实施任务。

<a name="task-020"></a>

#### TASK-020 报告提取范围

- 优先级 · P1 · E5
- 类型 · Implementation
- 风险 · Medium · 统计单位不清可能误导范围判断。
- 估算 · 1–2 人日
- 依赖 · [TASK-018](#task-018)

**实施内容**

- 统计发现的受支持文件、选中文件、解析尝试、候选注册、已提取回调、可识别的不支持注册及 Parser 诊断，定义各计数口径与范围。
- 在文本中解释空目录、无匹配和零提取测试。保持 v1 Review JSON 不变，仅在 opt-in v2 JSON 中包含可选 scope 对象。HTML 展示由 TASK-027 承接。

**验收标准**

- [x] 区分三类空结果及被筛选文件。范围提示不产生 FAKE 或改变退出语义，现有 Parser INVALID 行为保持不变。见[提取范围](./architecture.md#extraction-scope)。
- [x] 验证单文件多条诊断时的计数关系、v1 JSON 结构不变、v2 输出 scope，以及严格 Decision 投影兼容性。见[范围回归](../../tests/core/extraction-scope.test.ts)。

<a name="task-021"></a>

#### TASK-021 补齐规则样例

- 优先级 · P1 · E6
- 类型 · Validation
- 风险 · Medium · 错误标签可能掩盖规则回归。
- 估算 · 1–2 人日
- 依赖 · [TASK-012](#task-012)

**实施内容**

- 补齐 UT001、UT004、UT008、API001、E2E001–E2E004、PARSER001 的正向预期，以及 E2E008、E2E009、PARSER001 的非触发声明。
- 多输出规则分别提供 FAKE、WEAK 样例，增加独立 Parser 错误样例、来源与预期结果。

**验收标准**

- [x] 31 个目录 ID 均有正反证据。[样例报告](./benchmark-coverage.md)记录来源和契约符合性的边界。

<a name="task-022"></a>

#### TASK-022 校验样例测试归属

- 优先级 · P1 · E6
- 类型 · Implementation
- 风险 · Medium · Manifest 变更可能破坏已有样例。
- 估算 · 1–2 人日
- 依赖 · [TASK-003](#task-003), [TASK-021](#task-021)

**实施内容**

- 为 Manifest 增加版本化测试归属和可选证据位置。以多重集合比较精确 Finding 身份，保留共享证据的不同归属。
- 识别重复、遗漏和意外 Finding，在 TASK-002、TASK-003 批准的契约基础上定义 v1 处理与迁移。

**验收标准**

- [x] 即使汇总 ID 相同，将 Finding 归属到错误测试也必须失败。重复、遗漏和意外 Finding 均失败，v1 遵循已记录的迁移策略。
- [x] 覆盖同一规则的多条 Finding 和共享 Helper 位置，避免把不同归属误判为重复。

<a name="task-023"></a>

#### TASK-023 建设回归语料

- 优先级 · P1 · E6
- 类型 · Validation
- 风险 · Medium · 缺乏代表性的样例可能掩盖回归。
- 估算 · 2–3 人日
- 依赖 · [TASK-010](#task-010), [TASK-021](#task-021)

**实施内容**

- 增加 Jest、Vitest、Node assert、API 和 Playwright 源码样例，覆盖页面对象、定位器、Helper、Fixture、共享断言、参数化、条件断言和 Promise 链。
- 为已确认缺陷增加独立回归，按规则、误报、漏报和兼容性整理样例并记录来源。

**验收标准**

- [x] 每个回归用例记录[来源](../../benchmarks/regression/provenance.json)、预期 Finding 与排除项，详见 [Manifest](../../benchmarks/manifest.json)。审计只读取源码，绝不导入或执行样例。见[回归语料](./regression-corpus.md)。

<a name="task-024"></a>

#### TASK-024 在 CI 验证完整样例

- 优先级 · P1 · E6
- 类型 · Validation
- 风险 · Medium · CI 变更可能隐藏或引入失败。
- 估算 · 0.5 人日
- 依赖 · [TASK-021](#task-021), [TASK-022](#task-022), [TASK-023](#task-023)

**实施内容**

- 在文档规定的 CI 验证路径运行 npm run benchmark，保留普通 Review 退出码检查并同步本地命令。
- 验证预期 ID 错误、Finding 缺失、意外 Finding 和非触发违规，保留工作流的 Node.js 20 基线。

**验收标准**

- [x] 每类不匹配均使 Benchmark 与 CI 失败。正常 Benchmark 通过，review benchmarks 按文档返回 1。
- [x] Node.js 20 远端 GitHub Actions CI 在提交 `85203fc` 的 PR #19 run 72 中通过。见 [CI 运行](https://github.com/AI-Native-QA-Lab/ai-test-auditor/actions/runs/51538835785)。

<a name="task-025"></a>

#### TASK-025 验证 CLI 完整链路

- 优先级 · P1 · E6
- 类型 · Validation
- 风险 · Medium · 退出码回归可能影响自动化。
- 估算 · 1–1.5 人日
- 依赖 · [TASK-001](#task-001), [TASK-003](#task-003), [TASK-005](#task-005), [TASK-009](#task-009)

**实施内容**

- 使用真实源码贯穿 CLI Review、JSON 与 Envelope 投影、Decision 和 Gate，覆盖外部 Helper 与同行测试。
- 参考工作流可能提前停止，须独立验证各命令，区分非法 Envelope 与合法 INVALID 快照，覆盖 Advisory 和 Gate 参考投影。

**验收标准**

- [x] 现有 v1 退出码矩阵及 v2 身份、Decision 和 Gate 路径已通过本地回归。
- [x] 验证 Advisory 工作流遇 FAKE 不阻断，显式启用的 Gate 会阻断。

**命令退出码验收矩阵**

| 场景                     | Review | Decision | Gate |
| ------------------------ | -----: | -------: | ---: |
| UNASSESSED / 无 Finding  |      0 |        0 |    0 |
| 仅 WEAK                  |      0 |        0 |    0 |
| FAKE                     |      1 |        0 |    1 |
| 合法 INVALID 快照        |      2 |        0 |    2 |
| 非法 Envelope            |      — |        2 |    2 |
| 外部 Helper FAKE         |      1 |        0 |    1 |
| 同行测试，仅 WEAK        |      0 |        0 |    0 |
| 同行测试共享 FAKE Helper |      1 |        2 |    2 |

合法 INVALID 快照的 Decision 可返回 0；参考工作流可在 Review 返回 2 时提前停止，因此非法 Envelope 也会独立检查。TASK-003 的 v2 归属和 TASK-031 对 v1 同行共享 Helper 的失败关闭行为，已由本地 CLI 与身份回归覆盖。

<a name="task-026"></a>

#### TASK-026 解释评分口径

- 优先级 · P1 · E7
- 类型 · Implementation
- 风险 · Medium · 不清晰的分数可能夸大静态证据。
- 估算 · 0.5–1 人日
- 依赖 · [TASK-004](#task-004), [TASK-027](#task-027)

**实施内容**

- 在文本与 HTML 中先展示 FAKE、WEAK、INVALID、UNASSESSED 数量和实际审计范围，再展示分数。HTML 使用 TASK-027 的视觉基线。
- 解释 FTR 为 FAKE / (FAKE + WEAK + INVALID) × 100，包含独立的 Parser 诊断审计项。解释 Trust Score 按 Finding 扣分及其与已提取回调数的区别。
- 保持公式、JSON 和现有退出行为。

**验收标准**

- [x] 中英文均解释零已评估、全部 UNASSESSED、仅 Parser 诊断及单测试多 Finding。分数为启发式指标，不能证明测试强度。
- [x] 相同数据、状态和视口下，HTML 与批准的原型一致。

<a name="task-027"></a>

#### TASK-027 展示 finding 归属

- 优先级 · P1 · E7
- 类型 · Implementation
- 风险 · Medium · 错误链接或界面变更可能影响溯源。
- 估算 · 1–2 人日
- 依赖 · [TASK-003](#task-003), [TASK-004](#task-004), [TASK-020](#task-020)

**实施内容**

- 明显改造 HTML 前，先制作可查看原型和视觉验收基线，覆盖 Finding 归属、范围诊断与 TASK-026 评分汇总。
- 展示已批准的测试身份、真实证据位置及适用的 Helper 来源，在 HTML 中呈现范围诊断，保持转义和双语标签。
- 用相同页面、状态、数据、缩放和视口比较原型与实现。

**验收标准**

- [x] 审查者可从 Finding 定位所属测试和证据。保留布局、间距、排版、颜色、交互和溢出的视觉证据。
- [x] 批准的原型覆盖 TASK-026 评分汇总的状态与视口。TASK-026 验证评分汇总实现。

<a name="task-028"></a>

#### TASK-028 评审基线稳定性

- 优先级 · P2 · E7
- 类型 · Design
- 风险 · Medium · 身份变更可能使已有 Baseline 失效。
- 估算 · 1 人日
- 依赖 · [TASK-003](#task-003)

**实施内容**

- 使用 ruleId、filePath、line、classification、severity 评估现有 Baseline 身份，测试插入行、文件移动和重复 Finding。
- 测试身份可用后比较版本化指纹方案和迁移成本。

**验收标准**

- [x] 记录示例、取舍和决策。独立设计及迁移获批前保持现有匹配语义。

<a name="task-029"></a>

#### TASK-029 对齐公开文档

- 优先级 · P1 · E8
- 类型 · Documentation
- 风险 · Medium · 文档偏差可能错误描述公开行为。
- 估算 · 1–1.5 人日
- 依赖 · [TASK-011](#task-011), [TASK-016](#task-016), [TASK-020](#task-020), [TASK-025](#task-025), [TASK-026](#task-026), [TASK-027](#task-027), [TASK-028](#task-028)

**实施内容**

- 将 AGENTS、双语 README、架构、需求、规则、Context、Roadmap 和双语 Skill 与已交付行为对齐。
- 核对稳定版本、文件选择顺序、HTML 与 auto 行为、API 范围、规则输出、CLI 示例和迁移说明。覆盖 SKILL.md、SKILL_ZH.md、提示词、样例及 evals，在中文历史记录过程证据。

**验收标准**

- [x] 双语结构、事实、链接、命令示例和规则数量与实现一致。详细未来计划保留在 Roadmap，记录已知限制。
      本地文档记录 opt-in v2、报告源文件片段和兼容边界。发布状态见 TASK-030。

<a name="task-030"></a>

#### TASK-030 核对版本验收

- 优先级 · P1 · E8
- 类型 · Documentation
- 风险 · Medium · 证据不完整可能夸大版本就绪程度。
- 估算 · 0.5–1 人日
- 依赖 · [TASK-008](#task-008), [TASK-017](#task-017), [TASK-019](#task-019), [TASK-023](#task-023), [TASK-024](#task-024), [TASK-029](#task-029)

**实施内容**

- 按任务证据、依赖、版本门槛与非目标复核两个里程碑，将双语 Roadmap 与 Project 卡片对齐。
- 保留 v1.5 Evidence Contract 及后续语义、Mutation、需求和 Change-to-Test 提案，继续要求独立设计审批。

**验收标准**

- [x] 每项任务均有证据或明确批准的适用例外。v1.3 归属与 CLI 契约完整通过；不单独发布 v1.2.2（已合并进 v1.3），并记录 v1 相同快照的剩余限制。

## v1.5：Evidence Contract

**设计门槛：** 实现前必须独立设计并获得批准。

契约与实现：[证据契约](./evidence-contract.md)（已在本地完整实施：schema 校验器、fixtures、可重复 `--evidence` CLI 参数、输入/输出冲突保护、fail-closed `testId` 校验、双语文本与 HTML 投影及端到端不变性回归）。

定义版本化、可溯源的外部证据 envelope，用于 semantic、mutation、runtime、coverage、requirement、change 等输入。它必须保留来源、置信度与 schema 校验。外部证据可以展示或排序，但绝不能改写确定性 finding、classification、FTR、Trust Score、退出语义或 gate 输入。

初始卡片：`Evidence envelope design`、`Schema validator and fixtures`、`Reporter projection`、`Bilingual contract documentation`、`Compatibility validation`。

下方待审的 API 场景方案依赖该契约将需求适用性、源码到场景的关联、断言观察、运行结果和来源分别建模。此处只是提案，不代表 v1.5 范围已经获批。

## v2.0：Semantic Test Auditor

运行时、变异和 LLM 适配器仍属于未来证据层，v1.2 尚未交付。

**设计门槛：** 需要独立设计批准与安全审查。

探索测试意图、已观测 oracle、缺失 oracle 和可能存活缺陷假设的结构化证据。provider、凭据、网络和执行必须是显式 opt-in，`--no-ai` 必须继续支持。结果是供审查的证据，不是 `FAKE` 改写、`STRONG` 分类或默认测试生成。

## v2.1–v2.7：按证据类型扩展

这些版本均依赖获批准的前序证据契约：v2.1 API 语义审计、v2.2 E2E 语义审计、v2.3 显式 mutation runtime、v2.5 Change-to-Test analysis、v2.7 requirement traceability。它们必须使用独立 evidence namespace，不得静默扩大静态规则目录或暗示执行已发生。每个 Epic 从设计、契约/fixture、报告投影和边界验证卡开始。

### v2.1 提案：API 场景追溯（待审）

**状态：** 供维护者审阅的草案，尚未批准、排期或达到可实现状态。现有设计门槛继续有效。

#### 问题与当前边界

当前 API 规则逐个检查提取出的测试回调。API001–API010 识别有限的断言模式，例如只检查状态码、只检查 body 是否存在、请求回显、空结果和吞掉请求错误。它们不会识别 API 操作、定义该操作需要的场景，也不会判断测试集合是否包含成功路径、无效输入、授权、未找到、冲突、边界或其他适用场景。详见 [API 规则](../../src/rules/api.ts) 与[规则目录](./rules.md)。

当前还有分类限制：提取器将 Playwright 回调标记为 `e2e`，其他已支持的回调标记为 `unknown`；`--type auto` 保留提取结果。显式 `--type api` 会覆盖本次选中的每个回调，因此混合目录中的选择较粗。详见[提取器](../../src/core/extractor.ts)与[审查类型处理](../../src/core/audit.ts)。增加套件级场景报告前，应先刻画并完善现有 API 审查路径。

#### 目标

- 区分单个测试的断言质量与测试集合的场景追溯。
- 让项目为每个操作声明场景是必需、可选、不适用，还是尚未决定。
- 使用明确证据和不确定性，把静态可见的测试关联到操作与场景。
- 单独展示是否观察到可识别的断言，与测试是否执行并通过。
- 保持现有静态 finding、classification、FTR、Trust Score、退出码和仅 `FAKE` 门禁不变。

#### 第一阶段的非目标

- 不为所有接口推断统一场景清单。认证、分页、幂等性等场景因操作而异。
- 源码扫描不完整或测试使用不支持的动态 helper 时，不把未关联场景说成已证实缺少测试。
- 不声称源码关联证明场景已经运行、通过或验证了正确业务结果。
- 在必需场景的分母和证据语义经过评审和验证前，不输出场景覆盖率百分比。
- 第一阶段不添加 Java 解析或被审计源码执行能力，不访问网络或凭据，也不使用 LLM。

#### 建议的证据模型

保持三层证据相互独立：

1. **测试质量：** 当前针对单个回调的静态 finding，例如 API001 或 API010。
2. **场景追溯：** 在经审阅的 manifest 或静态可识别源码中找到的操作和场景关联。它表示关联证据，不表示执行或正确性。
3. **运行证据：** 未来通过显式适配器导入的测试结果。运行结果必须保留报告来源，且不能改写静态 finding。

建议以项目维护的版本化 JSON 场景 manifest 作为规范输入。OpenAPI 可以用于初始化操作清单，但不能替项目决定哪些业务场景必需。每个操作使用稳定的 `operationId` 或项目 ID、HTTP method 和 path。每个场景包含 ID、适用性（`required`、`optional`、`not_applicable` 或 `unknown`）及可选原因。例如：

```json
{
  "version": 1,
  "operations": [
    {
      "id": "users.create",
      "method": "POST",
      "path": "/users",
      "scenarios": [
        { "id": "success", "applicability": "required" },
        { "id": "invalid-email", "applicability": "required" },
        {
          "id": "unauthenticated",
          "applicability": "not_applicable",
          "reason": "Public registration endpoint"
        }
      ]
    }
  ]
}
```

每个操作/场景组合分别报告以下字段：

- **源码关联：** `linked`、`candidate`、`no_source_match` 或 `unassessed`。
- **断言观察：** `recognized`、`weak_only`、`none_recognized` 或 `unassessed`；这不判断业务正确性。
- **运行结果：** 只有在后续单独版本化的报告适配器提供时才出现；不得从源码推断。
- **来源信息：** manifest/spec 版本、扫描路径范围、源码位置、关联方法及 parser 或不支持语法的限制。

仅在扫描范围完整且已声明时，才能使用 `no_source_match`。部分选择、parser diagnostic、不支持的请求 helper、动态 endpoint 或有歧义的关联必须标记为 `unassessed` 或 `candidate`，不能断言确定缺失。

#### 建议的源码关联方式

以下证据顺序需通过覆盖所选请求客户端的 fixture 评审：

1. 版本化 manifest 或其引用的映射文件中显式声明测试到操作/场景的关联。
2. 在受支持的 JS/TS 请求形式中静态识别到完全匹配的 HTTP method 与字面 path。
3. 测试标题、文件名或间接 helper 相似度只能作为候选；不能单独构成确定性关联。

动态 path、不透明 wrapper、生成测试和存在多个可能操作的情况保持 `candidate` 或 `unassessed`。只有显式数据或受支持的静态语法能确立关联时，一个测试才可链接到多个场景。实现不得执行测试代码来解析关联。

#### 建议的推进顺序

| 阶段                   | 范围                                                                                                        | 待审证据                                                                                         |
| ---------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| 0. 加固现有 API 路径   | 刻画 `auto`、显式 `--type api` 与混合目录；选择保守的 API 识别信号；复核现有 API 规则的触发和 non-trigger。 | 聚焦回归 fixture，包含混合 API/unit 测试及有歧义/动态请求。                                      |
| 1. v1.5 证据契约       | 定义版本化操作/场景输入、源码关联状态、适用性、来源信息，以及与运行结果的严格分离。                         | 覆盖有效、无效、部分扫描和适用性未知场景的 schema fixture。                                      |
| 2. v2.1 JS/TS 追溯切片 | 根据 manifest 与支持的静态请求形式生成操作×场景报告；保持现有 `ata review` JSON 契约。                      | 带 happy path、负向、边界、不适用、有歧义和不支持场景的标注 fixture，以及精确 non-trigger 预期。 |
| 3. 后续运行适配器      | 仅在证据契约获批后考虑导入测试执行结果；保持 opt-in 并单独标注来源。                                        | 兼容性与来源校验，证明运行输入不会改写静态 finding 或门禁行为。                                  |

初始报告建议作为独立版本化的追溯结果（候选命令：`ata trace-api <tests> --contract <manifest>`），而不是把推断出的覆盖声明加入现有 review JSON。命令名称和呈现方式仍待评审。后续 Java 可以通过单独的语言 extractor 使用同一语言无关的场景契约；Java 不属于 v2.1 切片。

#### 验收证据

- 文档说明 `auto`、显式类型选择和混合目录下的 API 分类行为；有歧义的情况保持未评估。
- 每个场景结果都注明源码关联状态、断言观察、扫描范围和证据来源。
- 必需场景没有源码关联时，措辞是“在本次扫描范围内没有源码匹配”，不声称没有测试。
- 静态场景追溯不改变规则 ID、`FAKE`/`WEAK`/`UNASSESSED`、现有 JSON review 语义、分数、退出码或门禁输入。
- fixture 覆盖正向关联、反例、有歧义映射、不支持客户端、不完整扫描、parser diagnostic 和不适用场景。
- 实现完成前，中英文契约、CLI、示例和限制保持一致。

#### 待评审决策

1. 项目维护的 JSON manifest 是否应作为规范来源，并仅用 OpenAPI 初始化操作清单？
2. 首个匹配切片只支持显式映射，还是同时支持部分字面 method/path 请求形式？
3. 应采用独立的 `trace-api` 命令，还是未来 review 命令中单独命名空间的投影？
4. 第一批 fixture 应覆盖哪些 JS/TS 请求客户端与测试库？
5. 是否提供内置场景模板作为可选建议，并且不自动把任何场景标记为必需？

这些决策获批之前，本提案不构成发布承诺、覆盖率目标、框架保证或实现任务。

## v3.0：AI QA Agent 与 v3.x 语言

**设计门槛：** 两者都只是 Epic，不是可直接实现的功能。只有证据契约被证明后，Agent 才能收集显式证据、挑战假设并输出带不确定性标记的 assessment。新增语言一次只评估一种：使用语言专属 extractor 与 fixture，同时保持 evidence/assessment 层语言无关。

## 规划规则

- 本迭代计划是未来版本计划的唯一详细来源；README 和 Context 只能摘要或链接它，GitHub Project 镜像执行状态。
- 优先可解释、纯源码的证据，而不是只追求规则数量。
- `FAKE` 必须保持确定性；上下文提示保持 `WEAK` 或省略。
- Runtime、网络、凭据和 CI gate 始终显式 opt-in。
- Finding 与 assessment 是不同层；未来证据不得静默改变静态结论。

## 不作承诺

未获得维护者决策和验证证据前，不承诺日期、provider、mutation engine、阈值、覆盖率目标、未来框架支持或兼容性保证。
