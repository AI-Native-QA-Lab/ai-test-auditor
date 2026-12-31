<div align="right"><a href="../evidence-contract.md">English</a> · <strong>简体中文</strong></div>

# 证据契约提案（v1.5）

**状态：已在本地完整实施（`src/core/evidence.ts`、`src/cli.ts`、`src/reporters.ts`、`src/report-ownership.ts`）。** 2026-12-31 记录评审决定后，已完成 schema 校验器、fixtures、可重复 `--evidence` CLI 参数、输入/输出路径冲突保护、fail-closed `testId` 校验、双语文本与 HTML 证据投影（含 HTML 转义、空证据与解析诊断状态）以及端到端 `review -> decision -> gate` 不变性回归。见[迭代计划](./roadmap.md#v15evidence-contract)。

## 当前边界与依据

静态引擎是确定性的纯源码分析：不导入、不执行、不求值被审测试源码，不读取凭据，不使用网络。v1 的建议性 `ata decision` 投影已经拒绝 semantic/mutation 附件和未知字段，保持决策 envelope 只是已校验静态汇总事实的投影。

目前没有受支持的方式可以把外部证据展示在 finding 旁边。临时附件会带来三类风险：悄悄改写确定性分类、把生产方声明混入门禁输入、丢失让读者判断记录可信度的来源信息。本契约的目的，就是从结构上防止这三类失败。

## 非目标

- 不执行被审测试、不运行变异工具、不调用模型、不访问网络或凭据。生产方在本工具之外运行，审计器只读取显式指定的本地证据文件。
- 不把证据类型加入静态规则目录，不为生产方声明新建规则 ID。
- 不修改 FTR 与 Trust Score 公式、退出码含义（`0`/`1`/`2`）以及仅 FAKE 门禁（`mode: "gate"`、`blockOn: ["FAKE"]`）。
- 不声称关联证据能证明测试已运行、已通过，或断言了正确的业务结果。

## 提议的 Envelope

证据是独立、版本化的旁路（sidecar）JSON 文件，通过显式参数传入（提议的未来参数：`--evidence <path>`，可重复）。它从不嵌入 review JSON、decision envelope 或 gate envelope，因此现有严格读取器保持不变。

```json
{
  "version": "1",
  "producer": {
    "kind": "mutation",
    "name": "example-mutation-tool",
    "version": "1.0.0"
  },
  "generatedAt": "2026-12-31T00:00:00Z",
  "records": [
    {
      "id": "mutant-123-survived",
      "kind": "mutation.survived",
      "subject": { "testId": "<v2 test id>" },
      "summary": "Mutant in src/cart.ts survived the scanned suite.",
      "confidence": { "level": "high" },
      "provenance": {
        "sourcePath": "reports/mutation.json",
        "sourceLines": { "start": 10, "end": 12 }
      }
    }
  ]
}
```

- `producer.kind` 取值之一：`semantic`、`mutation`、`runtime`、`coverage`、`requirement`、`change`。`name` 与 `version` 标识生产工具。记录的 `kind` 必须使用生产方命名空间，例如 `mutation.survived` 或 `runtime.result`。
- `subject` 引用的是测试，而不是 finding，只携带 schema v2 的 `testId`。不支持 v1 文件/行关联：行范围通常无法唯一标识测试（见[测试身份契约](./test-identity.md)），接受它必然需要猜测。
- `summary` 是生产方提供的有界可读文本。审计器只校验其边界，不解释其内容。
- `confidence` 只携带 `level`（`high`/`medium`/`low`），描述生产方对自身记录的置信程度。没有理由文本，置信度也永远不提升或降低静态分类。
- `provenance` 指明声明来源（源文件，以及已知时的源行范围）。没有来源的记录无效：无归属的声明不得展示。
- 可选的 envelope 级 `generatedAt`（RFC 3339）是信息性的生产方元数据，绝不影响排序、校验或门禁。

## 校验（提议）

- 严格结构：任意层级出现未知字段、缺失必填字段、类型错误或不支持的 `version`，均为无效输入，按现有 CLI 输入错误边界以退出码 `2` 和可操作的信息报告。
- 有界大小：每个 envelope 记录数不超过 10,000；`id` 不超过 128 字符；`summary` 不超过 500 字符；生产方 `name`/`version` 各不超过 128 字符；文件总大小不超过 16 MiB，并尽可能先于解析执行。
- 同一 envelope 内记录 `id` 唯一，重复即无效。
- 只做确定性校验：读取器检查结构、边界与内部一致性，不访问显式证据路径之外的文件系统，不解析生产方声明的真伪，也不与执行结果比较。
- 输入安全复用 TASK-006/TASK-007 的保护：证据路径如与已发现测试文件、显式输入或目标报告路径碰撞，写入前拒绝；报告写入仍使用隔离临时文件。
- 无效证据绝不降级为部分展示：命令要么校验整个 envelope，要么报告输入错误，不做猜测。

## 报告投影（提议）

- 合法证据在文本/HTML 报告中以独立、明确标注的章节呈现，按 `kind` 分组，每条记录都展示生产方、置信度、来源与关联测试。未命中规则的测试仍为 `UNASSESSED`，证据不得把任何测试标注为 `STRONG`。
- 证据只能为自身章节做注解或排序以便呈现，不得重排、过滤、重标或注解单条静态 finding，也不得进入 JSON findings 数组或汇总计数。
- 关联解析失败即关闭：`testId` 不存在于审计结果中时，证据输入无效（退出码 `2`），不得把记录挂到猜测的测试上。因此证据需要 schema v2 审计结果。

## 不变性保证

同一源码下，添加或移除证据文件后，以下内容必须逐字节一致：findings（规则 ID、分类、严重级别、置信度、位置、说明、修复建议）、每条测试的分类、汇总计数、FTR、Trust Score、decision/gate 结果，以及 review/decision/gate 的退出码。任一回归都是契约违规，哪怕新展示看起来很有用。

## 实施完成前需要的验收证据

- Schema fixture：每种生产方类型都有合法 envelope，并覆盖无效用例（未知字段、重复 `id`、非法置信度、缺失来源、超尺寸、不支持的版本、未知关联对象），每例都断言退出码 `2` 且静态结果不变（适用时）。
- 不变性回归：带与不带证据的 review/decision/gate 输出在每个静态字段上完全一致；仅 FAKE 门禁仍只阻断 FAKE。
- 报告 fixture：中英文文本/HTML 证据章节，包括空证据与解析诊断状态，HTML 变更遵循 TASK-027 的视觉基线流程。
- 双语契约文档（本提案与其译文）与任何实施在同一变更中更新。

## 评审决定（2026-12-31 记录）

1. **边界：** 每个 envelope 记录 ≤10,000；`id` ≤128 字符；`summary` ≤500 字符；生产方 `name`/`version` 各 ≤128 字符；文件 ≤16 MiB。
2. **关联对象：** 只支持 schema v2 `testId`。v1 文件/行关联不支持，属无效输入。
3. **输入模型：** 旁路 JSON 文件，通过可重复的 `--evidence <path>` 传入；不做目录自动发现。
4. **置信度：** 只允许裸 `level`（`high`/`medium`/`low`），无理由文本。
5. **第一个实施切片：** 只做 schema 校验器与 fixtures，报告投影后置到后续获批切片。
6. **时间戳：** 允许可选的 envelope 级信息性 `generatedAt`，绝不影响排序、校验或门禁。

记录以上决定本身不构成实施批准，也不增加发布承诺、适配器或排期任务。[v2.1 API 场景可追溯性提案](./roadmap.md#v21-提案api-场景追溯待审)依赖本契约，但仍独立保持待审状态。

## 离线适配器

- **Stryker Mutation JSON（`ata evidence-from-stryker <strykerReport> --review <v2ReviewJson> [--output <path>]`）：** 将已生成的 Stryker 变异测试 JSON 报告离线转换为 `mutation` 证据 envelope，不运行 Stryker 或被审计测试。Stryker 测试条目按相对 POSIX 路径 + 注册行号唯一映射到 schema v2 `testId`（无行号时回退到唯一精确测试名）；未匹配或存在歧义的条目保守跳过。
- **运行报告（`ata evidence-from-runtime <runtimeReport> --review <v2ReviewJson> [--output <path>]`）：** 将已生成的 Vitest（`--reporter=json`）、Jest（`--json`）、Playwright JSON（`suites`）或 JUnit XML（`<testcase>`）运行报告离线转换为 `runtime` 证据 envelope（`runtime.test_passed`、`runtime.test_failed`、`runtime.test_skipped`），不执行测试。测试条目按相对 POSIX 路径 + 行号唯一映射到 schema v2 `testId`（无行号时回退到唯一精确标题）；未匹配或存在歧义的条目保守跳过。
