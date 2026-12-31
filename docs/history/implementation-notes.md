# 实施经验

## 2026-12-31 Runtime 离线适配器扩展：Playwright JSON 与 JUnit XML

在 `src/core/runtime-evidence.ts` 与 `ata evidence-from-runtime` 中直接统一支持三种主流离线运行报告格式（零新依赖，复用同一套 `testId` 唯一映射、16 MiB 普通文件分块读取与 `parseEvidenceEnvelope` 自检）：

1. **Playwright JSON**（`playwright-adapter`）：递归遍历嵌套 `suites[].specs[].tests[]`，将 `expected`/`passed`、`unexpected`/`failed`/`timedOut`/`interrupted`、`skipped` 映射为 `runtime.test_passed`、`runtime.test_failed`、`runtime.test_skipped`。
2. **JUnit XML**（`junit-xml-adapter`）：零依赖轻量解析 `<testcase>` 属性与 `<failure>`/`<error>`/`<skipped>` 子元素，按 `file`/`classname` + `line`（或唯一 `name`）映射 `testId`。
3. TDD：先在 `tests/core/runtime-evidence.test.ts` 新增 Playwright 嵌套 suite 与 JUnit XML CLI 端到端测试观察 2 项 RED，实现后 6/6 GREEN，并同步更新双语 `evidence-contract.md`。

## 2026-12-31 第二个离线证据适配器：Vitest/Jest Runtime JSON -> v1.5 Evidence Envelope

继续在 `develop` 上完成 `runtime` 离线证据适配器（纯离线 JSON 转换，不执行测试、不访问网络）：

1. 新增 `src/core/runtime-evidence.ts`：实现 `convertRuntimeReportToEvidence` 与受限读取 `loadRuntimeEvidence`（16 MiB 普通文件分块读取 + plain object 校验）。按相对 POSIX 路径（支持绝对路径后缀匹配）+ 行号（或唯一精确标题）将 Vitest/Jest `testResults[].assertionResults[]` 映射到 v2 `testId`，未匹配或歧义条目保守跳过；将 `passed`、`failed`、`skipped`/`pending`/`todo` 分别映射为 `runtime.test_passed`、`runtime.test_failed`、`runtime.test_skipped`，并通过 `parseEvidenceEnvelope` 自检。
2. 在 `src/cli.ts` 新增 `ata evidence-from-runtime <runtimeReport> --review <v2ReviewJson> [--output <path>]`，复用 `protectReportInputs` 与 `writeReport` 原子写入。
3. TDD：先写 `tests/core/runtime-evidence.test.ts` 观察模块缺失 RED，实现后 4/4 GREEN（含 CLI 端到端喂给 `review --schema-version 2 --evidence` 验证）。同步更新双语 `evidence-contract.md`。

## 2026-12-31 首个离线证据适配器：Stryker Mutation JSON -> v1.5 Evidence Envelope

按用户选择完成第一个真实 `--evidence` Producer（纯离线转换，不执行 Stryker 或测试、不访问网络）：

1. 新增 `src/core/stryker-evidence.ts`：实现 `convertStrykerReportToEvidence` 与受限读取 `loadStrykerEvidence`（16 MiB 普通文件分块读取 + plain object 校验）。按相对 POSIX 路径 + 注册行号（或唯一精确测试名）将 Stryker `testFiles` 映射到 v2 `testId`，未匹配或歧义条目保守跳过；将 `Killed`、`Survived`/`NoCoverage`、`Timeout` 分别映射为 `mutation.mutant_killed`、`mutation.mutant_survived`、`mutation.mutant_timeout`，并通过 `parseEvidenceEnvelope` 自检。
2. 在 `src/cli.ts` 新增 `ata evidence-from-stryker <strykerReport> --review <v2ReviewJson> [--output <path>]`，复用 `protectReportInputs` 与 `writeReport` 原子写入，输入错误统一返回退出码 `2`。
3. TDD：先写 `tests/core/stryker-evidence.test.ts` 观察模块缺失 RED，实现后 4/4 GREEN（含 CLI 端到端喂给 `review --schema-version 2 --evidence` 验证）。同步更新双语 `evidence-contract.md`。

## 2026-12-31 PR #19 全量复核后 P2 收口（括号形式 strict 覆写与中文锚点）

对 PR #19 全部 14 个提交（`493cbfe..89dc800`）与远端 CI（`quality`、`audit`、`audit-gate` 全部通过）完成双视角复核，确认无 P0/P1；仅剩 3 处可选 P2 本次一并修复：

1. `src/core/native-assertions.ts`：抽出 `isStrictNamespaceAccess`，在 `isNamespaceAssertionMethod` 中统一覆盖点访问与括号访问下的 `assert['strict'] = ...`、`assert.strict['equal'] = ...`、`assert['strict'].equal = ...`、`assert['strict']['equal'] = ...` 动态覆写；`tests/core/extractor.test.ts` 新增 2 条回归（先观察到 2 项 RED，期望 `UT001` 实际得到 `UT002`，实现后转 GREEN）：括号覆写 `strict` 命名空间与嵌套断言方法后，命名空间绑定不再被信任。
2. `docs/zh/roadmap.md`：TASK-019 验收锚点改为 `./rule-applicability.md#自动领域决策`，TASK-020 验收锚点改为 `./architecture.md#提取范围`，与中文标题保持一致。
3. `docs/zh/test-identity.md`：两处 `../roadmap.md#task-031` 改为同目录 `./roadmap.md#task-031`。

验证（sandbox 外全量重跑）：`npm run lint`、`npm run typecheck`、`npm run format:check`、`git diff --check` 通过；`npm test` 54/54 文件、699/699 用例通过；`npm run build` 通过；`npm run benchmark` 43/43 通过；`node dist/cli.js review benchmarks --format json` 按预期退出 `1`。静态边界不变：不执行被审计源码，不改变 `FAKE`/`WEAK`/`UNASSESSED`、FTR、Trust Score 与退出码契约。

## 2026-12-31 v1.5 Evidence Contract 完整收口（HTML 双语投影与 XSS 安全）

按用户要求完成 v1.5 最后一个切片（HTML 证据投影）：

1. 在 `src/reporters.ts` 中抽离 `groupEvidenceRecords` 统一文本与 HTML 的确定性分组排序，新增 `renderEvidenceHtmlSection`（独立 `<section id="external-evidence">`，双语标题与仅建议声明、全字段 `escapeHtml` 防 XSS、支持空证据与解析诊断状态），通过 `renderHtml` 传入 `src/report-ownership.ts` 的 `renderOwnedHtml`（无证据时 HTML 逐字节不变）。
2. 在 `src/cli.ts` 放开 `--schema-version 2 --format html --evidence ...`，接入 `renderHtml`；在 `tests/core/evidence-projection.test.ts` 覆盖中英文 HTML 渲染、`<script>`/`<img>` XSS 转义、空证据与 `PARSER001` 解析诊断状态。
3. 同步更新双语 `docs/evidence-contract.md`、`docs/zh/evidence-contract.md`、`docs/roadmap.md`、`docs/zh/roadmap.md`。

## 2026-12-31 node:assert strict、CaseBlock/ModuleBlock 回调解析与外层 helper 绑定保留（第五轮多 Agent 开发）

针对第四轮 [Node/Callback Auditor] 确认的三项 P1/P2 问题，按 TDD 先在 `tests/core/audit.test.ts` 新增 3 项端到端失败测试观察 RED，再完成最小化修复：

1. `node:assert` `strict` 形态识别（`src/core/native-assertions.ts`）：支持 `assert.strict.equal(...)`、`assert.strict(...)`、`require('node:assert').strict` 及 `node:assert/strict` 的 `strict` 命名绑定，并同步检测 `assert.strict` 及其子方法覆写。
2. `resolveLocalCallback` 补齐 `CaseBlock`（`switch`）与 `ModuleBlock`（`namespace`）作用域（`src/core/callback-resolution.ts`、`src/core/scope-analysis.ts`）：防止 `switch` / `namespace` 内局部 helper 穿透绑定到外层假断言函数，同时支持解析 `switch` 分支内定义的局部 helper。
3. `visibleNativeAssertionBindingsAt` 保留外层 helper 可见绑定（`src/core/extractor.ts`）：在回调外层节点（`callback.parent ?? callback`）而非 `callback.body` 过滤绑定，由 `nodeAssertionName` 在各调用点按 `isShadowedAtNode` 精确判定，避免测试内 `const ok = ...` 抹除顶层 helper 中的 `node:assert` 断言。

## 2026-12-31 UT012 裸 expect 与 E2E007/E2E008/E2E009 漏报修复（第四轮多 Agent 开发）

经第四轮只读静态分析审计发现三处高频 AI 测试漏报，按 TDD 新增 6 项失败用例观察 RED 后完成最小化修复：

1. `UT012` 补齐 `await expect(...)` 及仅带 `.not`/`.resolves`/`.rejects` 的裸 `expect` 检测（`src/rules/utils.ts`）：在 `bareExpectCalls` 解包循环中纳入 `AwaitExpression` 与修饰符属性访问，防止此类无效断言逃逸为 `UNASSESSED`。
2. `E2E009` 覆盖 `const` Locator 变量上的未 `await` 页面动作（`src/rules/e2e.ts`）：在 `isUnawaitedPageAction` 中复用 `isPageOrLocatorExpression`，捕获 `const btn = page.getByRole(...); btn.click();`。
3. `E2E007` 与 `E2E008` 解耦并补齐异步修饰符（`src/rules/e2e.ts`）：`E2E007` 覆盖条件分支内的所有已识别 `expect` 断言，`E2E008` 补充捕获未 `await` 的 `.resolves`/`.rejects` 异步断言。

## 2026-12-31 Playwright suite 提取、API/E2E 误报收窄与排序兜底（第三轮多 Agent 开发）

结合第二轮复核遗留的 2 项 P2 与第三路只读静态分析审计新发现的 3 项问题，按 TDD 新增 4 项失败测试观察 RED 后完成修复：

1. Playwright suite 提取补齐（`src/core/extractor.ts`、`tests/core/extractor.test.ts`）：在 `suiteRegistrationModifiers` 补充 `serial`、`parallel`、`fixme`，消除 `test.describe.serial/parallel/fixme` 内测试（含 `FAKE` 测试）被静默漏检的问题。
2. `API001` / `E2E002` / `E2E010` 补齐 `hasCompleteAssertions()` 守卫（`src/rules/api.ts`、`src/rules/e2e.ts`）：避免含 `assert.ok(val, 'msg')`、`assert.rejects(...)` 等其他 `node:assert` 断言的测试被误报为“仅校验 status/URL/空 UI”。
3. `E2E005` 排除 Playwright 非 CSS 引擎选择器（`src/rules/e2e.ts`）：在 `isUnstableSelector` 中放行 `text=`、`role=`、`data-testid=`、`data-test-id=`、`data-test=`、`internal:`，避免 `text=Sign in`、`text=Order #123` 被误判为不稳定 CSS 选择器。
4. `statementMayExitEarly` 区分嵌套 `switch`/循环内无标签 `break`/`continue`（`src/rules/callback-execution.ts`）：不将内层 `switch` 的 `break;` 误判为外层函数块提前退出。
5. `renderEvidenceTextLines` 补齐 `provenance.sourcePath`/`sourceLines`/`confidence.level`/`summary` 排序兜底键（`src/reporters.ts`），保证跨文件同 `producer@version` 与同 `record.id` 时仍严格全序。

## 2026-12-31 静态规则准确性与 v1.5 证据契约验收补齐（第二轮多 Agent 复核）

经两路只读子 Agent 并行审计静态规则边界与 v1.5 Evidence Contract 验收缺口，按 TDD 先新增 7 项失败用例观察 RED，随后最小化修复并同步双语规则文档：

1. `UT008`/`E2E006` 排除 `expect.soft`（`src/rules/utils.ts`、`src/rules/unit.ts`、`src/rules/e2e.ts`）：在 `Assertion` 记录 `isSoft`，避免 Vitest/Playwright 不抛异常的软断言在空 `catch` 中误报 `FAKE`（降为 `WEAK`）。
2. 本地 Helper 守卫提前退出传播（`src/rules/callback-execution.ts`）：在 `localHelperCallbackInvocation` 中对块与 `switch` 子句语句顺序追踪 `statementMayExitEarly`，使 `if (!ok) return; cb();` 之后的回调调用正确保持 `uncertain`（`WEAK`），不再误报 `UT002` `FAKE` 或漏报 `UT001` `WEAK`。
3. `E2E006` 补全普通 `expect` 吞异常检测（`src/rules/e2e.ts`）：先检查空 `catch` 是否吞掉任意可达非软断言，再对 `WEAK` 回退检查 `containsPlaywrightCall`，消除 Playwright E2E 测试中 `try { expect(title).toBe('Dashboard'); } catch {}` 的 `FAKE` 漏报。
4. `UT011` 收窄至正向等值比较（`src/rules/utils.ts`、`src/rules/unit.ts`）：为 `node:assert` 否定比较方法标记 `isNegated: true`，并在 `UT011` 补充 `isEquality`，消除 `assert.notStrictEqual(nextId(), nextId())` 与 `expect(nextId()).toBeLessThan(nextId())` 的 `WEAK` 误报。
5. v1.5 证据投影确定性与验收补齐（`src/reporters.ts`、`src/cli.ts`、`tests/core/evidence-projection.test.ts`）：同 `kind` 组内按确定性字段排序（与 `--evidence` 顺序和 `generatedAt` 无关）；`protectEvidenceInputs` 拒绝重复 `--evidence` 文件并容错目录内断链；补齐 `review -> decision -> gate` 端到端不变性、`INVALID` 解析诊断 + `--evidence` 及 `--format json` 失败关闭回归。

## 2026-12-31 多 Agent 复核后的 P1/P2 修复与加固

经双视角代码与契约复核后，按 TDD 先补失败测试（确认 8 项 RED）再做最小修复，覆盖以下四类问题：

1. `src/rules/source-flow.ts`：`isLocallyReachable` 在 `ts.CaseClause` 上检查 `parent.statements` 前序中断语句时，排除 `current === parent.expression`，避免将 `case <expr>:` 表达式中可达的断言或 Helper 回调误判为不可达（防止 `UT001` `FAKE` 误报）。
2. `src/core/evidence.ts`：`loadEvidenceEnvelope` 改用 `open` + `handle.stat()`（校验 `isFile()` 与 `size <= 16 MiB`）+ 受限分块读取，消除非普通文件阻塞/OOM 风险与 `stat`/`readFile` TOCTOU；`requireGeneratedAt` 增加显式日历日期/闰年与 `00–23` 小时校验，拒绝 `Date.parse` 静默进位的非法时间戳（如 2 月 30 日、24 点）；`requireObject` 与 `requireExactKeys` 限制为 plain object 并使用 `Object.hasOwn`，拒绝原型链继承属性绕过。
3. `src/cli.ts` 与 `src/reporters.ts`：新增 `protectEvidenceInputs` 在加载证据前拦截 `--evidence` 与显式输入或已发现测试文件的路径/inode 冲突（退出码 `2`）；放开无 `--evidence` 时的 `--schema-version 2 --format text` 以保持增删证据的退出码不变性；文本证据分组改用确定性码元排序并对单行字段折叠换行符。
4. 双语文档同步：修正 `docs/zh/evidence-contract.md` 三处指向英文文档的站内链接为中文目标与锚点，并清理 `docs/roadmap.md` / `docs/zh/roadmap.md` 中 `TASK-003` 残留的 v1.2.2 阻塞表述。

## 2026-12-31 v1.5 首个切片：Evidence schema 校验器与 fixtures

按已记录的评审决定实施首个切片（报告投影与 `--evidence` CLI 参数后置）：新增 `src/core/evidence.ts`，提供严格结构校验（任意层级未知字段、必填字段、类型与版本）、定版边界（记录 ≤10,000、`id` ≤128、`summary` ≤500、producer 字段 ≤128、文件 ≤16 MiB 且先行限长）、记录 `kind` 的 producer 命名空间校验、重复 `id` 拒绝、只支持 v2 `testId` 的 `subject`、只含裸级别的 `confidence`、强制 `provenance`（含可选有序行范围）与可选 envelope 级 RFC 3339 `generatedAt`；文件加载对缺失/不可读、无效 JSON 与超限文件统一抛出 `EvidenceError`，不降级部分结果。因投影尚未接入，静态输出不变性天然保持；CLI 暂不暴露 `--evidence`，避免先行出现会忽略输入的死参数。TDD：先写 `tests/core/evidence.test.ts` 并观察模块缺失 RED，再实现转绿，43 项（6 种 producer、30 余无效用例、加载与限长）全部通过。双语证据契约与 Roadmap 状态同步更新；本切片仅新增库模块与测试，无既有行为变更。

## 2026-12-31 v1.5 Evidence Contract 设计草案

按路线图 v1.5 设计门槛，起草双语[证据契约提案](../evidence-contract.md)：定义版本化旁路 JSON envelope（producer/kind 命名空间、testId 关联、confidence、强制 provenance）、严格有界校验、fail-closed 投影以及 findings/分类/汇总/FTR/Trust Score/退出码/仅 FAKE 门禁的逐字节不变性保证，并列出实施完成所需的 fixture/invariance 证据。2026-12-31 维护者记录 6 项评审决定（上限定版：记录 ≤10,000、`id` ≤128、`summary` ≤500、producer 字段 ≤128、文件 ≤16 MiB；只支持 v2 `testId`；旁路 `--evidence` 可重复；置信度只留裸级别；首切片只做校验器与 fixtures、投影后置；允许可选 envelope 级信息性 `generatedAt`），双语草案已据此修订，状态为已记录决定、尚未批准实施。双语 Roadmap 的 v1.5 章节增加草案链接；同步修正双语测试身份契约中已过期的 v1.2.2 例外表述（与 2026-12-31 修订发布计划一致）。本次仅文档，无行为变更。

## 2026-12-31 switch 子句内不可达回调调用的 P1 修复

复核 `src/rules/source-flow.ts` 的 `isLocallyReachable` 时发现，语句前置中断检查仅覆盖 `ts.Block` 和 `ts.SourceFile`，未覆盖 `ts.CaseClause` / `ts.DefaultClause`，导致本地 Helper 在 `switch` 的 `case`/`default` 子句中 `break`/`return` 之后调用回调参数时仍被误计为不确定执行证据（将 `UT001` 降为 `WEAK`）。先在 `tests/core/fake-boundaries.test.ts` 新增 `switch` 子句正反回归，观察到 2 项预期 RED；随后将 `ts.isCaseOrDefaultClause(parent)` 纳入 `isLocallyReachable`，70 项 `fake-boundaries` 测试全部转绿，并同步双语规则文档。

## 2026-12-31 TASK-031 发布计划修订与 TASK-030 版本验收收口

维护者就 TASK-031 无法在 v1 快照中表达的共享 Helper 归属反例作出修订发布计划决定：不单独发布 v1.2.2，将 v1.2.2 的全部安全写入、API010 收窄、规则目录/快照校验以及 v1 Decision/Gate 歧义拒绝（退出码 `2`）直接合并进 v1.3。v1.3 中 opt-in v2 测试身份与归属（TASK-003）已通过完整 Review/Decision/Gate/Benchmark 契约，v1 保留原有 JSON 字段与 fail-closed 歧义拒绝行为，并继续如实记录同行互换 Helper 的 v1 相同快照边界。双语 `docs/roadmap.md`、`docs/zh/roadmap.md`、`docs/context.md` 与 `docs/zh/context.md` 已同步关闭 TASK-031 与 TASK-030 验收项；PR #19 仍保持 open、未合并、未打 tag 发布。

## 2026-12-31 默认参数初始化器回调改写检查补齐

复核发现本地 Helper 后续参数的默认初始化器（如 `function invoke(cb, unused = (cb = () => {}))` 或解构赋值 `unused = ({ cb } = replacement)`）可在进入函数体前改写回调参数，但此前 `hasPotentialWriteInScope` 仅扫描函数体，导致原始回调被误判为确定执行并触发 UT002 FAKE。先基于 `tests/core/fake-boundaries.test.ts` 中新增的五项正反回归观察到 3 项预期 RED（2 项无关/自身默认值正例通过）；随后将 `hasPotentialWriteInScope` 的扫描根类型扩展至 `ts.ParameterDeclaration`，并在 `localHelperCallbackInvocation` 中检查 `argumentIndex + 1` 之后的参数节点。修复后 `tests/core/fake-boundaries.test.ts` 全部 63 项通过。双语规则与 Roadmap 同步更新，TASK-031 发布决策与 TASK-030 版本结论继续阻塞。

## 2026-12-24 表达式体 Helper 参数检查补齐

P1 复核发现参数写入检查被 ts.isBlock 限制，表达式体箭头 Helper 的直接和解构写入仍可能将原始回调误认成确定执行，导致 UT002 FAKE 误报。新增四项正反回归，先观察两项 RED、两项正例通过；将 hasPotentialWriteInScope 的扫描根类型扩展为表达式并移除调用方块状函数体限制，复用原有词法遮蔽和写入位置检查。修复后 FAKE 边界与回调聚焦 59 项通过。中英文规则及 Roadmap 同步，TASK-031 发布决策与 TASK-030 保持阻塞。

## 2026-12-24 空值合并短路的 P1 修复

可达性复核发现 false、0、空字符串、括号布尔值及 BigInt 字面量后的 ?? 右侧仍被分析，导致不可执行的 UT002/API010 FAKE 误报。新增八项正反回归，观察六项 RED、两个 null 正例通过，再在共享 isExcludedBranch 中排除非空基本字面量的右侧，不求值未知表达式。修复后 FAKE 边界与 API010 聚焦 83 项通过。双语规则和 Roadmap 同步记录；TASK-031 发布决策及 TASK-030 继续阻塞。

## 2026-12-24 回调参数改写的 P1 误报修复

按优先级复核 Decision/Gate 输入与 Helper 执行证据，发现 Helper 回调参数在调用前被直接、解构或条件写入后，仍将传入回调视为确定执行并报告 UT002 FAKE。先增加五项正反回归，观察三项预期 RED；随后复用 hasPotentialWriteInScope，将调用前存在参数写入的执行证据降为不确定，UT001 保持 WEAK，不推断运行时的新目标。调用后的赋值和遮蔽作用域写入仍保留原有正例。聚焦 FAKE 边界与回调测试通过 49 项。双语规则与 Roadmap 同步；TASK-031 发布决策和 TASK-030 版本结论继续阻塞。

## 2026-12-24 按优先级修复 Helper 回调可达性

P0 复核未发现新的兼容归属修复点，TASK-031 发布决策保持阻塞。P1 复核发现本地 Helper 在 return/throw 后调用回调时，仍将该回调中的 UT002 视为 FAKE；if(false)/while(false) 中的参数调用也被错误计为不确定执行证据。先增加四项回归并观察全部 RED，再在参数调用分析中复用 isLocallyReachable，聚焦 FAKE 边界与回调测试通过 44 项。双语规则与 Roadmap 同步记录此边界，不引入运行或网络行为。

## 2026-12-24 整体审查及循环可达性修复

对 main 到 PR #19 的全部改动进行规格和规范审查，确认 source-only、保守 FAKE、显式 v2 身份迁移和已批准报告范围方向一致。审查发现 API010 会将 while(false) 和 for(;false;) 循环体及更新表达式中的请求视为可达。聚焦测试先出现 3 项预期 RED（误报 API010），修复共享 isExcludedBranch 后 API010 与 FAKE 边界测试共 66 项通过。保留 for 初始化和 do...while 首次执行的正例，双语规则文档同步说明。TASK-031 发布决策和 TASK-030 版本结论仍未批准。

## 迁移清单

| 旧资料                                   | 新的规范位置                                                     |
| ---------------------------------------- | ---------------------------------------------------------------- |
| 已完成的 v0.1–v1.0 specs 与 plans        | 本 `docs/history/` 文档集与当前项目文档                          |
| `docs/process/implementation-record*.md` | `docs/history/implementation-notes.md`                           |
| 待实施的 optional AI assist 设计         | `docs/superpowers/specs/2026-09-08-optional-ai-assist-design.md` |

## 可复用实践

### 材料决策

实现先区分当前事实、假设和未来工作。行为变化先有独立设计和批准；Roadmap 是未来版本计划的唯一详细来源。公开项目文档保持中英文同步，过程资料和历史参考以中文维护。

### 验证命令

行为变更遵循已观察到的 RED/GREEN；交付前运行 `npm test`、`npm run lint`、`npm run typecheck`、`npm run format:check`、`npm run build`、`node dist/cli.js review benchmarks --format json` 与 `git diff --check`。基准审计预期返回 `1`，因为它包含确定性 `FAKE` fixture。

### 工程与审查

参考工作流使用最小权限，审计和 gate 的 `0`、`1`、`2` 必须被明确处理。提交前精确暂存并检查缓存差异；审查发现要先复现或用回归测试确认，再做最小修复。

### 已知限制

静态审计不证明运行时质量、覆盖率、变异得分或发布就绪性。未来 runtime、mutation 与模型能力必须是显式、独立、可验证的适配层，且不能改写 v1.0 静态结论。

## 2026-09-09 文档收敛

本次将已完成版本的过程资料抽象为中文历史参考，双语项目文档保留当前使用契约，Context 记录稳定基线。已验证：文档契约测试、完整 `npm test`（175 项）、lint、typecheck、format check、build 和 `git diff --check` 通过；基准审计按预期以退出码 `1` 返回确定性 `FAKE` 发现项。

## 2026-09-09 npm 分发边界

`v1.0.1` 将 npm 发布物限制为编译后的 `dist/`、双语 README 与许可证；源码、测试、历史过程资料和 CI 配置保留在 GitHub 仓库，不进入运行时 CLI 包。`prepack` 在打包和发布前执行 TypeScript 构建，避免分发过期产物。

## 2026-09-09 npm 运行时依赖修复

发布后的 CLI 在全局安装环境中会加载 TypeScript Compiler API；因此 `typescript` 必须位于 `dependencies`，不能仅位于 `devDependencies`。`v1.0.2` 以补丁版本修正该 manifest 契约，并增加回归测试以防止再次遗漏。

## 2026-09-09 发布产物回归测试

npm CLI 的符号链接回归测试需要先生成 `dist/`；测试通过 Node 的模块解析定位 TypeScript 编译器，兼容干净 CI checkout 与共享依赖的本地 worktree。`v1.0.3` 只修复该验证前置条件，审计行为与 npm 运行时产物保持不变。

## 2026-09-09 HTML 报告口径与中文提示

HTML 汇总将 `summary.total` 明确标注为“静态审计项”，并单独展示由 AST 提取的测试回调数；两者在存在解析诊断时可以不同，均不等同于测试运行器的注册实例数。中文报告同时显示分类和严重度的中文含义与稳定枚举值。`E2E001`–`E2E004` 的规则 ID 提供悬浮说明，但不改变规则判定、静态汇总、FTR、Trust Score 或退出码。

## 2026-09-09 Allure 风格静态审计工作台

HTML 报告按文件聚合发现项并显示数量，修复建议改为原生折叠详情；筛选后空文件组自动隐藏，并新增按分类导航与中文无障碍标签。该改动只优化离线展示，不执行测试、不引入 Allure 或网络依赖、不暴露测试源码，也不改变发现项、FTR、Trust Score 或退出码。

## 2026-09-10 输出路径提示

`review --output <path>` 默认保持标准输出干净；新增可选 `--print-output-path`，在报告原子写入成功后向标准错误输出绝对路径。该提示不改变报告内容、退出码或 JSON schema，便于调用方生成本地文件链接。

HTML 未指定 `--output` 时会写入当前目录的默认文件：英文为 `audit.html`，中文为 `audit-zh.html`。text 与 JSON 继续写入标准输出，避免破坏管道与结构化消费者。

## 2026-09-10 v1.1.0 发布版本

`v1.1.0` 汇集静态 HTML 审计报告的口径澄清、中文分类/严重度提示、规则 ID 悬浮说明、Allure 信息架构风格的离线工作台，以及 HTML 默认输出路径与可选绝对路径提示。它仍是源码静态审计：不会执行被审计测试，也不将未评估项解释为测试质量结论。

## 2026-09-10 报告可读性修复

规则 ID 的解释不能只依赖浏览器原生 `title`，因为部分报告查看器不会显示该提示。HTML 报告改为提供可见的悬浮和键盘焦点 tooltip；“按规则浏览”同时直接显示规则短解释。文件分组以文件名作为标题，完整路径降为可换行的次级信息，以保留溯源能力并减少长绝对路径对阅读层级的干扰。

中文 HTML 报告对 `E2E001`–`E2E004` 同时本地化问题说明和修复建议；JSON 与文本报告仍保留规则引擎的稳定原始消息，因此不会改变机器消费者或静态发现语义。

## 2026-09-10 v1.1.1 发布版本

`v1.1.1` 修复离线 HTML 报告在部分查看器中无法展示原生规则说明的问题，补足 E2E 规则导航、正文提示以及中文问题说明与修复建议，并优化文件路径的阅读层级。静态发现、原始分类、FTR 和 Trust Score 的计算语义保持不变。

## 2026-09-10 按框架静态口径

HTML 报告新增 Vitest、Playwright 与 Jest 的框架分组，分别展示 AST 提取的静态测试回调数及关联发现项数。报告明确运行器注册实例未执行、未统计：该分组不能替代 Playwright/Vitest 的 `--list` 或实际执行结果。发现项仍按源文件关联，无法可靠归属到已提取回调的异常诊断不被虚构分配到某个框架；静态发现、FTR、Trust Score 和退出码保持不变。

## 2026-09-10 后续路线图与 Project 治理

`v1.1.1` 已发布不代表旧版 v1.1 计划完成。因版本号已使用，未完成的稳定性、公开契约、配置与报告目标统一转入 `v1.2`，并与规则增强、证据质量和 benchmark 工作一起排期。当前规则基线为 Unit 6 条、API 2 条、E2E 4 条和 Parser 1 条；v1.2 可以增强这些审计，但每条新增规则均须保留确定性/静态边界并具有正反例、benchmark 与双语文档。

GitHub Project 是路线图的执行视图：卡片记录版本、边界、验收证据、风险和状态；它不替代路线图，也不得把设计卡或未验证工作表述为已交付。获得 `project` scope 后，已在 `naodeng` 下创建 [AI Test Auditor Roadmap](https://github.com/users/naodeng/projects/3)：包含 v1.2 的 7 张执行卡，以及 v1.5、v2.0–v2.7、v3.0、v3.x 的 9 张 Epic 卡。所有卡片均已写入路线图版本、工作类型、证据状态、风险与路线图状态。

## 2026-09-20 v1.2 规则扩充与验证

材料决策：v1.2 保持确定性、纯源码边界，将 Unit、API、E2E 各扩充到 10 条稳定规则；新增规则只接受有边界的 AST 证据，依赖上下文的提示保持 `WEAK`，未命中的测试保持 `UNASSESSED`。增加 version `1` benchmark manifest，用精确的 finding/classification 身份和明确的 `nonTriggers` 固定三类 fixture 契约；不执行 fixture 源码，也不引入运行时、网络、mutation 或模型证据。

已观察的验证链：规则目录先以 RED 暴露缺失的 ID 与版本行为，再以 GREEN 通过；Unit、API、E2E 新规则分别完成正反例 RED/GREEN；benchmark manifest、配置兼容性、locale、reporter 无障碍状态和双语文档契约均完成聚焦 RED/GREEN。`npm run benchmark` 已实际构建并通过 3 个 v1.2 fixture（Unit/API/E2E 各 1 个），每个 fixture 均比对精确 finding/classification 身份。

最终 fresh 门禁：`npm test` 通过 23 个测试文件、239 个测试；`npm run lint`、`npm run typecheck`、`npm run format:check`、`npm run build`、`npm run benchmark` 和 `git diff --check` 均通过。`node dist/cli.js review benchmarks --format json` 按既有约定以退出码 `1` 返回确定性 FAKE/WEAK 发现项，并非命令错误。

已知限制：本迭代证据仍是静态源码和 fixture 一致性证据，不代表真实运行时质量、覆盖率、mutation、precision、recall、业务验收、部署或发布完成。

## 2026-09-20 v1.2 review follow-up

审查发现并修复四项边界问题：空 benchmark manifest 不再以 `0/0 passed` 假通过；配置中的显式 `null` 不再被当作缺省 version/include/exclude；package manifest 读取或解析失败会转换为受控的输入错误和退出码 `2`；中英文 Context 标题与 v1.1.1 基线保持一致。

本次修复先为四类行为补充回归测试并观察到聚焦 RED（4 个新增失败断言），再做最小实现；聚焦 GREEN 为 3 个测试文件、55 个测试通过。修复后的 fresh 门禁为 23 个测试文件、239 个测试通过，lint、类型检查、格式检查、构建、benchmark 和 diff check 均通过；benchmark 为 3/3 fixture，通过 `review benchmarks` 返回的退出码 `1` 仍仅表示样例包含确定性 FAKE/WEAK 发现项。

## 2026-09-20 v1.2.0 发布版本

v1.2.0 正式完成并发布 v1.2 静态审计增强：Unit、API、E2E 各维护 10 条规则；增加 version `1` 的纯源码 benchmark corpus；加固配置、CLI 输入、报告本地化与文档契约；继续保持不执行被审计源码、不访问网络、不引入运行时、mutation 或模型证据的边界。

发布提交前再次通过 23 个测试文件、239 个测试，lint、typecheck、format、build、benchmark（3/3）和 `git diff --check`；`package.json` 与 `package-lock.json` 同步为 `1.2.0`。

## 2026-09-20 advisory workflow 退出语义修复

GitHub Actions run `35501372111` 的 checkout、依赖安装和 build 均通过，失败点是 advisory workflow 在成功生成审计与 decision summary 后继续执行 `exit "$audit_exit"`；改动测试先观察到该旧契约的 RED，再将 `.github/workflows/audit-reference.yml` 改为发现项仍写入 Summary 但以 `0` 完成。无效输入 `2` 仍失败，显式 `audit-gate-reference.yml` 的 gate 退出语义保持不变。

本次修复后的聚焦 workflow 测试为 5/5，完整测试为 23 个文件、239 个测试通过；lint、typecheck、format、build、benchmark（3/3）和 `git diff --check` 均通过。

## 2026-09-20 v1.2.1 发布版本

v1.2.1 是 v1.2.0 的补丁发布，包含 advisory GitHub Actions workflow 退出语义修复：发现项仍写入 Job Summary，不再让 advisory workflow 因静态 FAKE/WEAK 结果失败；无效输入 `2` 与显式 gate 语义保持不变。

发布提交前通过 23 个测试文件、239 个测试，lint、typecheck、format、build、benchmark（3/3）和 `git diff --check`；`package.json` 与 `package-lock.json` 同步为 `1.2.1`。

## 2026-09-27 Node 原生断言识别

背景决策：Node `node:test` 回调纳入框架识别，框架值为 `node-test`；直接 `assert(...)`、`assert.method(...)` 以及从 `node:assert` 静态声明的绑定作为可识别的原生断言。比较型原生断言复用 `UT002`、`UT003`、`UT011` 的既有静态规则；Node 测试仍保持 `type: "unknown"`，因为 `node:test` 本身不能证明测试属于 unit、API 或集成类型。封装和间接 helper 不作推断，保持 `UNASSESSED`；审计器不 import、执行或解析运行时依赖。

验证证据：先为 Node 框架提取和 `assert.strictEqual` 断言补充回归测试并观察到聚焦 RED（2 条失败）；最小实现后聚焦 GREEN 为 4 个测试文件、86 个测试通过。复核参数顺序时又补充“独立 actual/expected 不应误报”的回归测试并观察到 1 条 RED，修正后聚焦 GREEN 为 4 个测试文件、87 个测试通过。随后增加同名业务函数反例，观察到 1 条 RED 后收紧为直接 `assert` 调用，聚焦 GREEN 为 1 个测试文件、48 个测试通过。最终 `npm test` 通过 23 个测试文件、244 个测试，`npm run lint`、`npm run typecheck`、`npm run build`、`npm run benchmark`（3/3）和 `git diff --check` 通过；本次变更文件的 Prettier 检查通过。完整 `npm run format:check` 仍仅被既有未跟踪的 `.impeccable/hook.cache.json` 阻断，本次变更文件没有格式问题。

实际审计验证：构建后的 `node dist/cli.js review /Users/nao.deng/awsomeCode/dsh-qa/test --format json` 识别 264 个测试回调，其中 219 个为 `node-test`，没有产生 `UT001`；修正原生断言参数顺序后静态汇总为 1 个 `FAKE`、40 个 `WEAK`、223 个 `UNASSESSED`。这只证明当前源码模式被正确提取和评估，不代表 dsh-qa 的运行时质量、覆盖率、mutation 或业务验收。

## 2026-09-27 报告发现项卡片样式修正

Impeccable detector 指出离线 HTML 报告的 finding 卡片使用 4px 左侧彩色边框，形成典型 side-tab 视觉。该反馈判定为真实设计问题，已改为 1px 中性全边框，`FAKE` 仅使用较暗的边框色；没有新增 ignore 或压制规则。报告数据、分类、发现项、FTR、Trust Score 和交互行为保持不变。

验证：`tests/reporters.test.ts` 的 22 个测试、lint、typecheck、`git diff --check`、本次变更文件的 Prettier 检查均通过；手动 detector 对 `src/reporters.ts` 返回空结果。

## 2026-10-23 项目品牌图形

新增 `assets/favicon.svg` 与 `assets/github-social-preview.jpg`，并在中英文 README 的“项目素材”章节展示。图标以放大镜和源码行表达静态审阅；GitHub 社交预览使用深色扫描插画，并明确写出“source-only”定位，不暗示测试执行、LLM 审查或质量通过结论。社交图为 1280×640 JPEG，低于 GitHub 当前 1 MB 上传限制，可在仓库 Settings 的 Social preview 中上传；本次只准备 README 展示和素材，没有修改 GitHub 仓库设置。

## 2026-09-27 Node 原生断言绑定误报修复

审查发现：`node:assert` 的具名 import 或别名虽然是有效断言，却因回调源码不包含文件级 import 而被 `UT001` 判为 `FAKE`。修复将静态 `node:assert` 绑定作为可选 `TestCase` 元数据传入规则；它只记录 ESM 的 default、namespace 和具名绑定，不做模块解析或执行。封装和间接 helper 仍不被推断，旧的直接 `assert(...)` 与 `assert.method(...)` 识别保持不变。

验证链：先增加真实 extractor → rule-engine 回归并观察到 RED，随后最小实现后聚焦测试 GREEN；`npm test` 通过 23 个测试文件、245 个测试，lint、typecheck、build、benchmark（3/3）、`git diff --check` 和本次变更文件的 Prettier 检查均通过。完整 `npm run format:check` 仍只被既有未跟踪的 `.impeccable/hook.cache.json` 阻断。构建后的 dsh-qa 审计没有产生 `UT001`；这些结果只证明源码模式识别，不代表运行时质量或业务验收。

## 2026-10-14 Node 断言遮蔽误报与 CommonJS 识别修复

审查发现 Node 断言识别仍有边界缺陷：回调或外层词法作用域中的参数、局部声明遮蔽 ESM 导入的 assertion 名称时会按名称误命中；CommonJS 以字面量 `require('node:test')` 和 `require('node:assert')` 声明依赖时，Node 框架与 assertion 绑定未被识别；回调源码与文件作用域分离后，未绑定的文件级自定义 `assert` 名称及被重新赋值的 CommonJS assertion 别名也可能被误认。修复只接受静态绑定、按测试调用位置过滤外层遮蔽，并排除可见重赋值；不执行源码或调用 require。英文/中文 README、规则、架构和 Skill 同步说明这一支持边界。

RED/GREEN 证据：遮蔽回归先运行 `npx vitest run tests/core/extractor.test.ts`，观察到期望 `UT001`、实际却得到 `UT002`；作用域修复后同命令通过 10 个测试。CommonJS 回归再次运行同一命令，观察到框架仍为 `unknown` 且没有 native assertion bindings；实现后同命令通过 11 个测试。type-only import 回归第三次运行同一命令，观察到它被误识别为原生断言并产生 `UT002`；排除 type-only 绑定后同命令通过 12 个测试。补充的 switch 跨 case 遮蔽反例确认现有作用域检查已正确处理该语法，无需额外实现。后续文件级自定义 `assert` 与可变 CommonJS 绑定回归先运行 `npx vitest run tests/core/extractor.test.ts`，观察到两项期望 `UT001` 的用例都错误得到 `UT002`；增加文件级绑定和写入检查后，`npx vitest run tests/core/extractor.test.ts tests/core/rule-engine.test.ts` 通过 2 个文件、63 个测试。外层块级遮蔽回归再次运行 `npx vitest run tests/core/extractor.test.ts`，观察到期望 `UT001`、实际却得到 `UT002`；将遮蔽筛选放到完整文件中的测试调用位置后，同一聚焦命令通过 16 个测试，extractor 与 rule-engine 合计 64 个测试通过。

最终审查又发现 CommonJS assertion namespace 的方法可在源码中被直接替换。新增回归先运行 `npx vitest run tests/core/extractor.test.ts`，观察到期望 `UT001`、实际得到 `UT002`；忽略存在直接方法替换的 namespace 后，`npx vitest run tests/core/extractor.test.ts tests/core/rule-engine.test.ts` 通过 2 个文件、65 个测试。识别边界限于源码中可见的直接成员赋值、更新和删除，不推断经别名或动态 helper 发生的修改。

扫描器复核发现 Vitest 已排除 `.worktrees/`，但 audit scanner 仍会递归审计其中的 checkout；文件扩展名正则也在 scanner 和 audit 各维护一份。新增 `.worktrees` fixture 后运行 `npx vitest run tests/core/scanner.test.ts`，观察到 scanner 错误纳入工作树测试文件；加入共享 `isSupportedTestFile` 并忽略该目录后，`npx vitest run tests/core/scanner.test.ts tests/core/audit.test.ts` 通过 2 个文件、9 个测试。

本次最终验证：`npm test` 通过 23 个文件、255 个测试；lint、typecheck、build、`npm run benchmark`（3/3）、变更文件 Prettier 检查和 `git diff --check` 通过。namespace 方法替换检测按 TypeScript 的 `DeleteExpression` 节点实现，最终 typecheck 与 CLI 入口测试通过。全仓 `npm run format:check` 被本地 Git exclude 中 `.impeccable/hook.cache.json` 的格式问题阻断，该文件未修改。构建后 `node dist/cli.js review benchmarks --format json` 汇总 30 个测试（12 FAKE、9 WEAK、9 UNASSESSED），JSON 中包含 25 个 finding；命令按约定以退出码 `1` 结束，这是 fixture 中存在静态 findings 的预期结果。

审查记录补充：2026-09-27 前一条实现记录没有保存聚焦 RED/GREEN 命令；无法从记录中可靠还原，未补造历史命令。本次记录保留了实际观察到的命令和结果。

## 2026-10-14 既有规则识别与误报边界复核

本轮先复核 v1 已有识别与规则，不新增规则 ID 或测试框架类型。修正测试回调中的可执行语法遍历：直接调用的本地 helper 与常见 Promise/数组回调可参与判断，未调用的嵌套 helper 不再掩盖 `UT001` 或制造 API/E2E 断言；增加嵌套作用域遮蔽检查。完善 Jest、Vitest、Playwright、Node test 的静态绑定与修饰符识别，并收紧框架特有 modifier、`expect`/原生断言别名、静态 CommonJS require 和可见重赋值边界。现有 API 规则纳入 Node 原生比较断言，修复否定断言误报；E2E 规则补齐现代 Playwright async matcher、复合 class/id selector 判断和否定空值断言边界。scanner 与单文件审计共用测试文件识别，并跳过 `.worktrees/`。

回归采用 RED/GREEN：为 modifier 提取、文件级 `var` 遮蔽、Node API 断言、否定 API/E2E 断言、复合 selector、未调用 helper、现代 Playwright matcher、循环解构重赋值和嵌套块 helper 遮蔽等边界逐项增加测试；实现前对应回归观察到错误提取、缺失/多余 finding 或预期 `UT001` 被错误压制，实现后聚焦 extractor 与 rule-engine 测试通过 2 个文件、108 个测试。新增参数化回归确认 Jest globals、Vitest 与 Playwright 的 CommonJS `expect` 别名都会参与对应规则。基准语料从 3 个扩展为 7 个契约用例，新增 unit/API/E2E matcher 和 Node assert 用例，并为非触发模式设置明确契约；`npm run benchmark` 通过 7/7，没有 missing、unexpected 或 non-trigger violation。

最终验证：`npm test` 通过 23 个文件、298 个测试；`npm run lint`、`npm run typecheck`、`npm run build`、`git diff --check` 与全部本次变更文件的 Prettier 检查通过。全仓 `npm run format:check` 仍只报告本地 Git exclude 中的 `.impeccable/hook.cache.json` 格式问题，该缓存未修改。构建后 `node dist/cli.js review benchmarks --format json` 审计 37 个 fixture 测试，得到 14 个 `FAKE`、11 个 `WEAK`、12 个 `UNASSESSED`；命令以退出码 `1` 结束，因为被审计的 benchmark 本来包含 findings。该汇总用于确认 CLI 可审计这些 fixture，不是测试质量百分比或运行时质量证明。

边界：静态识别限于已知绑定、局部源码语法及有限的可执行回调/直接 helper；动态包装、运行时别名、外部 helper 的语义、测试实际执行结果和覆盖率仍不在本轮证明范围。English/Chinese README、规则、架构、路线图、benchmark 与 Skill 说明已同步本轮支持边界。

## 2026-10-14 同文件具名测试回调识别加固

继续完善既有框架提取，不新增规则 ID 或框架类型。原提取器只接收内联函数回调，漏掉 Jest、Vitest、Playwright 和 Node `node:test` 常见的 `test(name, callbackFunction)` 形式；新增同文件函数声明及直接以函数初始化的变量解析，并把可见作用域写入检查归入 `scope-analysis`。不解析导入函数或任意别名；遇到遮蔽、函数级 `var` 遮蔽、循环赋值或静态可见的重赋值时保留未评估边界。

RED/GREEN：新增正向测试覆盖同文件函数声明与函数变量，负向测试覆盖导入函数、参数遮蔽、函数级 `var`、变量/函数重赋值和循环赋值。运行 `npx vitest run tests/core/extractor.test.ts -t 'imported, shadowed, or reassigned callback identifiers'` 时，先观察到 3 个本应未提取的注册被错误解析；实现并收拢作用域写入逻辑后，`npx vitest run tests/core/extractor.test.ts tests/core/rule-engine.test.ts` 通过 2 个文件、110 个测试。

验证：`npm test` 通过 23 个文件、300 个测试；`npm run lint`、`npm run typecheck`、`npm run build`、变更文件 Prettier 检查与 `git diff --check` 通过；`npm run benchmark` 通过 8/8，无 missing、unexpected 或 non-trigger violation。构建后 CLI 审计 benchmark 的 38 个测试回调得到 15 个 `FAKE`、11 个 `WEAK`、12 个 `UNASSESSED`；退出码 `1` 是因为 fixture 含静态 findings。全仓 `npm run format:check` 只被 `.impeccable/hook.cache.json` 的格式问题阻断；该文件被本地 Git exclude 忽略，本轮未改动。

限制：named callback 仅处理同文件、直接函数绑定与有边界的静态作用域；动态包装、导入解析、任意别名、实际运行结果及覆盖率仍不在审计证据范围内。

## 2026-10-14 原生数组 callback 遍历边界加固

继续补强已有规则的可执行语法遍历，不新增规则或框架类型。`find`、`findIndex`、`findLast`、`findLastIndex`、`flatMap`、`sort` 和 `toSorted` 的内联 callback 之前被忽略，导致其中已有断言时仍可能错误产生 `UT001`。将这些名称纳入受限 Array callback 集合，并保留未知方法不自动视为会执行 callback 的负向控制。另发现静态空数组的 callback 确定不会运行；现在对可见的空 Array 字面量跳过其中 callback，避免内部断言掩盖 `UT001`。

RED/GREEN：`npx vitest run tests/core/rule-engine.test.ts -t 'native array|arbitrary methods'` 先观察到 7 个常见 Array callback 用例错误得到 `UT001`，未知方法负向控制通过；实现后规则遍历识别这些 callback。随后针对 `[].map(() => expect(1).toBe(1))` 的回归先观察到只产生 `UT002`、缺少 `UT001`；增加空数组保护后 `npx vitest run tests/core/rule-engine.test.ts` 通过 1 个文件、71 个测试。Playwright 规则测试也确认这些 callback 内的可识别 matcher 不会使 journey 被误判为无断言。benchmark 的 Unit fixture 加入 `Array.find` callback 正向样例。

验证：`npm test` 通过 23 个文件、310 个测试；lint、typecheck、build、变更文件 Prettier 检查与 `git diff --check` 通过；`npm run benchmark` 通过 8/8。构建后 CLI 审计 benchmark 的 39 个测试回调得到 15 个 `FAKE`、11 个 `WEAK`、13 个 `UNASSESSED`；退出码 `1` 是 fixture 含静态 findings 的预期结果。全仓 `npm run format:check` 仍只被本地 Git exclude 忽略的 `.impeccable/hook.cache.json` 格式问题阻断，该缓存未修改。

边界：callback 识别限于静态列出的 Promise、Array、polling 与 `toPass` 调用形式；不会推断任意方法的执行语义，也不会把空 Array 字面量内的 callback 当成有效断言。未命中的测试仍是 `UNASSESSED`，不代表运行时质量结论。

## 2026-10-14 可执行 callback 与既有规则误报复核

整体复核发现 callback 遍历只按方法名推断执行会漏掉自定义对象上的 `map`、`then`、`catch`、`poll`、`toPass` 等同名方法；相反，`sort` / `toSorted`、单元素无初始值 `reduce` 和全空位数组的 callback 并不保证运行。遍历现在只识别有语法证据的直接 Array 字面量 callback，以及返回或等待的 primitive `Promise.resolve` / `Promise.reject` 链；另识别已绑定的 Vitest / Playwright `expect.poll` 与 Playwright `expect(callback).toPass()`。同时修复 Playwright `toPass` callback 的 AST 位置识别。E2E005 现处理 `xpath=` 与 `css=` engine 前缀；Node 原生断言识别补充 `import { strict as assert } from 'node:assert'`，并排除 CommonJS object-rest 绑定造成的伪断言。

RED/GREEN：新增 callback 执行边界回归后，`npx vitest run tests/core/rule-engine.test.ts` 首次观察到 13 项失败，覆盖不确定数组/Promise/custom-method callback、engine-prefixed selector 与 `toPass` 内部 matcher；修正后与提取器回归合并运行，`npx vitest run tests/core/rule-engine.test.ts tests/core/extractor.test.ts` 通过 2 个文件、153 项。strict assertion 和 CommonJS rest 用例先运行 `npx vitest run tests/core/extractor.test.ts -t 'strict assertion export|CommonJS object rest binding'`，观察到 2 项失败，新增绑定约束后聚焦测试通过。另为 API005 否定属性断言补强元数据回归；代码已有 `isNegated` 保护，因此无需生产代码变更。

验证：最终 `npm test` 通过 23 个文件、345 项；`npm run lint`、`npm run typecheck`、`npm run build` 和 `npm run benchmark`（8/8）通过。构建后 `node dist/cli.js review benchmarks --format json` 审计 39 个 fixture 回调，汇总为 15 个 `FAKE`、11 个 `WEAK`、0 个 `INVALID`、13 个 `UNASSESSED`；退出码 `1` 是 benchmark fixture 含静态 findings 的预期结果。`git diff --check` 通过。全仓 `npm run format:check` 仍因本地 Git exclude 忽略的 `.impeccable/hook.cache.json` 格式问题退出 `1`，该缓存保持未修改；变更文件的 Prettier 检查另行验证。

边界：静态 callback 白名单不证明任意对象方法或运行时替换后的执行语义；Promise 推断限于源码中可见的原生 primitive resolve/reject 形式和直接返回/等待关系。漏识别的测试继续保持 `UNASSESSED`，不代表运行时质量结论。

## 2026-10-14 函数作用域 callback 写入检查加固

继续完善具名测试 callback 的既有解析边界，不新增规则 ID 或测试框架类型。复核发现，作用域写入检查覆盖了赋值表达式，却漏掉嵌套块中的 `var callback = ...` 初始化和 `for (var callback of ...)`。这些写入可能覆盖先前识别出的 callback，令审计使用不确定的旧函数体。解析器现在会拒绝这类有同一函数/模块变量作用域的 callback，同时区分嵌套函数自己的 `var` 绑定；class static block 等不同变量作用域不会污染外层判断。

RED/GREEN：`npx vitest run tests/core/extractor.test.ts -t 'nested var initializer'` 先复现了错误提取；加入初始化写入判断后该用例通过。`npx vitest run tests/core/extractor.test.ts -t 'var for-of initializer'` 再复现 `for...of` 变量目标漏判；补齐迭代声明检查后，与嵌套函数局部 `var` 负向控制、既有具名 callback 用例一起通过，聚焦结果为 1 个文件、4 个测试。

验证：`npm test` 通过 23 个文件、313 个测试；`npm run lint`、`npm run typecheck`、`npm run build` 通过；`npm run benchmark` 通过 8/8，无 missing、unexpected 或 non-trigger violation。构建后 CLI 审计 benchmark 的 39 个测试回调得到 15 个 `FAKE`、11 个 `WEAK`、13 个 `UNASSESSED`；退出码 `1` 是 fixture 含静态 findings 的预期结果。全仓 `npm run format:check` 仍只报告本地 Git exclude 忽略的 `.impeccable/hook.cache.json` 格式问题；变更文件 Prettier 检查和 `git diff --check` 通过。

边界：本修复只拒绝静态可见且处于相同变量作用域的写入；动态调用、运行时覆盖和 callback 实际执行结果仍不在静态证据范围内。

## 2026-10-14 E2E008 显式丢弃 matcher promise 识别

继续加固现有 Playwright 规则，不新增规则 ID。审查发现 `void expect(...).toHave...()` 明确丢弃异步 matcher Promise，但原 E2E008 只检查裸表达式语句，因此会漏报。现在将 `void` 直接包裹的已识别异步 matcher 纳入 E2E008；已等待的 matcher、同步 matcher，以及直接传给 `Promise.all` 的 matcher 调用均保持为不触发形式。英文/中文规则目录和现有 E2E matcher benchmark fixture 已同步这一边界。

RED/GREEN：新增 `void expect(page.getByRole('heading')).toBeVisible()` 回归后运行 `npx vitest run tests/core/rule-engine.test.ts -t 'E2E008 for direct unawaited matchers'`，先观察到只有 E2E003、缺少 E2E008；增加显式 `void` 判断后，`npx vitest run tests/core/rule-engine.test.ts -t 'E2E008 for direct unawaited matchers|recognizes unawaited Playwright async matchers'` 通过 1 个文件、2 个测试，原有 await 与 Promise.all 负向控制也通过。

验证：`npm test` 通过 23 个文件、313 个测试；lint、typecheck、build 通过；`npm run benchmark` 通过 8/8。构建后 CLI 审计 benchmark 的 39 个回调得到 15 个 `FAKE`、11 个 `WEAK`、13 个 `UNASSESSED`；退出码 `1` 是 fixture 含静态 findings 的预期结果。变更文件 Prettier 检查和 `git diff --check` 通过；全仓 `npm run format:check` 仍只报告本地忽略的 `.impeccable/hook.cache.json`。

边界：规则仍只识别直接表达式和显式 `void` 丢弃，不追踪赋值给变量后是否再被等待的 promise 生命周期；该限制避免将稍后正确 await 的变量误报。

## 2026-10-14 本地断言 helper 重赋值边界

继续校正既有规则遍历，不新增规则 ID 或测试类型。审查发现，本地函数 helper 即使在声明后、直接调用前被重新赋值，遍历器仍会因同 block 中存在同名调用而追踪原函数体；这会把已被替换的旧断言算作测试断言。现在只在直接调用之前没有静态可见的绑定写入时，才跟踪声明函数；调用之后的重赋值不会抹掉先前有效的直接调用。英文和中文规则说明已同步该边界。

RED/GREEN：新增声明后重赋值回归后运行 `npx vitest run tests/core/rule-engine.test.ts -t 'local assertion helper with a visible reassignment'`，观察到只有 `UT002`、缺少应有的 `UT001`。随后发现全作用域写入检查也会漏掉调用后才发生的重赋值；为此增加“调用早于重赋值仍计入原断言”的负向控制并观察到缺少断言 finding 的 RED。按具体写入位置比较后，`npx vitest run tests/core/rule-engine.test.ts -t 'directly called local assertion helper|local assertion helper with a visible reassignment|local assertion helper called before a later reassignment|uncalled helper shadowed'` 通过 4 个测试；重赋值前调用、重赋值后调用和嵌套遮蔽均分别保持预期识别。

验证：`npm test` 通过 23 个文件、315 个测试；`npm run lint`、`npm run typecheck`、`npm run build`、`npm run benchmark`（8/8）、本轮源码/测试/双语规则文档的 Prettier 检查与 `git diff --check` 通过。`npm run format:check` 仍只被本地 Git exclude 忽略的 `.impeccable/hook.cache.json` 格式问题阻断，该缓存未修改。构建后 CLI 审计 benchmark 的 39 个回调得到 15 个 `FAKE`、11 个 `WEAK`、13 个 `UNASSESSED`；退出码 `1` 是 fixture 含静态 findings 的预期结果。

边界：helper 仅在同一 block 中直接调用且绑定无静态可见写入时跟踪；动态重赋值与别名语义不作推断，未识别断言的测试仍按现有契约报告 `UT001`，未命中的测试仍为 `UNASSESSED`。

## 2026-10-14 整体 Review 缺陷修复

修复整体代码 Review 确认的四项问题：严格 decision envelope 现在接受并验证提取器输出的 `expectBindings`，避免 GitHub reference workflow 在合法审计结果上解析失败；具名 callback 的 `expect` 与 Node 原生断言可见性按 callback 定义处的词法作用域判定，不再按注册调用点误判；提取器跳过未调用函数和测试 callback 内的延迟注册，同时继续遍历 suite callback、立即调用函数及静态解析到的直接本地 helper，并识别 `describe.skip` / `describe.only` 等 suite 变体；英文和中文规则目录移除了表格中断行，使 UT012 之后的规则保持在同一张表内。没有新增规则 ID 或框架类型。

RED/GREEN：修复前，decision matcher metadata、具名 callback 的 shadowing 和未调用 helper 三类聚焦回归均观察到预期失败。实现后 `npx vitest run tests/core/extractor.test.ts tests/core/decision.test.ts` 通过 68 项；补充 parameter shadow、简洁箭头 helper、IIFE、suite helper 与嵌套 test registration 边界后，最终 `npm test` 通过 23 个文件、319 项。

验证：最终 `npm run lint`、`npm run typecheck`、`npm run build`、`npm run benchmark`（8/8）、本轮源码/测试/中英文规则文档的 `npx prettier --check ...` 和 `git diff --check` 通过。全仓 `npm run format:check` 仍因 `.impeccable/hook.cache.json` 格式问题退出 1；`git check-ignore -v` 确认该本地缓存由 `.git/info/exclude` 忽略，本轮未修改。构建后 `node dist/cli.js review benchmarks --format json` 审计 39 个回调，汇总为 15 个 `FAKE`、11 个 `WEAK`、0 个 `INVALID`、13 个 `UNASSESSED`；命令以 1 退出是 benchmark 中存在静态 findings 的既有语义。

边界：函数遍历只跟踪静态可解析的直接本地调用，不跟踪 helper 别名、动态调用或任意 callback API；未命中的测试仍为 `UNASSESSED`。decision envelope 只保留源码审计所需的绑定元数据，不据此推断运行时测试结果。

## 2026-10-14 整体 Review 边界校正与覆盖补强

继续审查现有规则的确定性边界，不新增规则 ID 或测试类型。UT003 对结构相同的两次求值保留 `FAKE` 仅限可由语法确定的情形；属性/下标读取、类型转换、模板插值、展开、显式修改，以及会创建新身份的数组、对象、函数、class、RegExp 和 JSX 表达式均降为 `WEAK`。Promise settlement 推断会保留已知 fulfilled 状态：若 `.catch()` callback 因该状态不可能执行，后续 `.then()` 中的断言不会被误判为不在测试 callback 内。E2E009 的 action 结果引用检查按词法绑定区分同名遮蔽与外层闭包读取，并且不把简单赋值左值当成读取。

RED/GREEN：为重复属性/下标读取、类型转换、新建身份和只写重赋值增加回归，修复前分别观察到 UT003 错误为 `FAKE`、E2E009 漏报；去掉 class/JSX 身份保护时回归再次失败，恢复后通过。已知 fulfilled Promise 经 `.catch(...).then(...)` 的回归先观察到 UT001 误报，修复后与 unknown settlement 控制一起通过。最终聚焦命令 `npx vitest run tests/core/rule-engine.test.ts -t 'side-effectful expression|fulfillment when a catch|E2E009 for explicit page actions without await'` 通过 1 个文件、3 个测试。

验证：`npm test` 通过 23 个文件、355 个测试；lint、typecheck、build 通过；benchmark 通过 12/12。构建后 `node dist/cli.js review benchmarks --format json` 审计 44 个 callback，得到 13 个 `FAKE`、17 个 `WEAK`、14 个 `UNASSESSED`、0 个 `INVALID`；退出码 `1` 是 fixture 含静态 findings 的预期语义，输出未包含内部 `expectBindings`。`git diff --check` 通过。全仓 `npm run format:check` 只因 `.impeccable/hook.cache.json` 格式问题退出 `1`；`git check-ignore -v` 确认其由本地 `.git/info/exclude` 忽略，未修改缓存；变更文件的 Prettier 检查通过。

边界：规则只判断源码中可见的表达式结构与变量读取；不会执行用户代码或推断页面 action 的运行时调度。`WEAK` 是风险提示，不表示断言必然失败或页面 action 必然竞态；未命中仍为 `UNASSESSED`。

## 2026-10-23 API 场景追溯设计草案

根据当前 API 规则边界与 `auto` 分类行为，补充 v2.1 API 场景追溯提案，并同步英文和中文路线图。草案将单测断言质量、源码场景关联和运行结果分成独立证据层；建议先加固既有 API 类型选择，再定义 v1.5 证据契约，最后评估 JS/TS 静态场景映射。当前文档状态为待 review，未获批、未排期，本轮没有修改分析器行为。提案明确了 `no_source_match` 只针对完整且声明的扫描范围，并禁止把源码关联表述为运行通过或业务覆盖证明。

## 2026-10-23 测试 callback 误报复核与降级

对 `naodeng.com.cn/tests` 的源码审计与代码复核发现三类既有边界问题：UT001 未跟进已导入 `fast-check` 的 `fc.assert(fc.property(...))` callback；E2E001 未识别当前测试直接调用的外层 suite helper；断言只在接收者不透明的 `.forEach` callback 中时仍被报为确定的 `FAKE`。补充完整源文件与当前测试 callback 的内部分析上下文，以便按精确回调边界分析并解析同文件外层 helper；公开审计结果继续剥离该内部上下文。`fast-check` 只识别静态 default/namespace import、对应 `assert(property(...))` 形态和可确定的正运行次数；不透明集合 callback 不视为已执行，若其内部（包括嵌套集合 callback）有唯一断言，则 UT001/E2E001 降为 `WEAK`。进一步修复完整源文件分析下 E2E007 将测试外层条件注册当作 journey 内条件的误报；测试内部条件仍触发规则。

RED/GREEN：先新增 `fast-check`、不透明 `.forEach`、外层 suite 已调用/未调用 helper 回归；`npx vitest run tests/core/audit.test.ts` 在实现前观察到 3 项预期失败。之后为测试外层条件注册新增回归，先观察到错误的 E2E007；为嵌套不透明集合回调增加回归，先观察到 UT001 仍被错误标为 `FAKE`。边界修复后，`npx vitest run tests/core/audit.test.ts tests/core/rule-engine.test.ts tests/core/extractor.test.ts` 通过 3 个文件、182 项。

验证：`npm test` 通过 23 个文件、366 项；`npm run lint`、`npm run typecheck`、`npm run build`、本轮全部变更文件的 Prettier 检查和 `git diff --check` 通过。全仓 `npm run format:check` 只因本地忽略的 `.impeccable/hook.cache.json` 格式问题退出 1，该缓存未修改。构建后 benchmark CLI 审计 44 个回调，得到 13 个 `FAKE`、17 个 `WEAK`、14 个 `UNASSESSED`，36 个 finding；退出码 1 是 benchmark fixture 存在静态发现项的预期行为。重新静态审计目标仓库的 563 个测试回调后得到 1 个 `FAKE`、304 个 `WEAK`、258 个 `UNASSESSED`，其中无 E2E001；6 个 UT001 都为 WEAK。仅余的 E2E006 位于 `toc.spec.ts`：空 catch 吞掉 Playwright 执行错误，后续 `expect(true).toBe(true)` 不能验证旅程结果，按当前规则边界仍属合理确定性 finding。E2E005 新增的 23 个 finding 对应被当前测试调用的外层 helper 中 class/tag selector，均保持 WEAK；E2E007 回到 37 项，未把条件测试注册算成条件断言。

边界：目标仓库只做静态源码审计，没有执行它的测试；这些分类不证明运行时结果、覆盖率或质量。未命中的测试仍为 `UNASSESSED`，`Trust Score` 也不是质量结论。原有路线图和 API 场景追溯草案保持原样并继续保留在工作区。

## 2026-10-24 重复审计及测试注册/Locator 追溯修正

重新审计 `naodeng.com.cn/tests` 后复核 563 个已提取回调，原结果为 1 个 `FAKE`、304 个 `WEAK`、258 个 `UNASSESSED`。代码复核发现插值模板测试名被 `testName` 拒绝，因此包含 `${...}` 标题的测试注册调用点完全没有进入审计；E2E005 也只识别直接以 `page` 为接收者的 selector 调用，未覆盖 Page 派生的 Locator 链。现在模板标题按源码形式保留，每个注册调用点只提取一次，不展开循环值；E2E005 可沿 Page/Locator/FrameLocator 链追踪直接调用和可见 `const` 别名，同时排除普通对象同名方法及循环/解构绑定遮蔽的别名。

RED/GREEN：为插值模板标题、Page 派生 Locator、不相关对象 `.locator()` 和循环/解构变量遮蔽增加回归；先观察到模板标题未提取，以及别名 locator 漏报/被遮蔽变量误报，修复后 `npx vitest run tests/core/extractor.test.ts tests/core/rule-engine.test.ts` 与完整 `npm test` 通过。复核 E2E006 时发现没有断言的 `try/catch` 也被报为 `FAKE`；新增回归先观察到该分类过强，随后实现为 try 内有可识别 Playwright 断言时 `FAKE`、否则 `WEAK`，并将 matcher 断言本身纳入 Playwright 调用识别。聚焦 E2E006 回归通过。

验证：完整测试通过 23 个文件、377 项；`npm run lint`、`npm run typecheck`、`npm run build`、本轮文件 Prettier 检查通过。全仓 `npm run format:check` 仅因本地忽略的 `.impeccable/hook.cache.json` 格式问题退出 1。benchmark CLI 静态审计 44 个回调，得到 12 个 `FAKE`、18 个 `WEAK`、14 个 `UNASSESSED` 和 36 个 finding；退出码 1 是 fixture findings 的预期行为。再次静态审计目标仓库共提取 673 个回调，得到 1 个 `FAKE`、393 个 `WEAK`、279 个 `UNASSESSED`、0 个 `INVALID`，finding 总数为 1169，未发现 E2E001。相对第一次审计，提取了 110 个插值模板标题的回调调用点；新增 finding 全为 `WEAK`：E2E005 增加 352 个、E2E007 增加 32 个、E2E003 增加 2 个，没有新增 `FAKE`。唯一 `FAKE` 仍是 `tests/e2e/specs/toc.spec.ts:92` 的 Playwright 错误被吞后以恒真断言结束。

边界：审计只读取源码，没有运行目标项目测试。`WEAK`、`UNASSESSED` 与 `Trust Score` 不证明目标测试的运行效果、覆盖率或整体质量。调整后目标目录中的 `toc.spec.ts:92` 仍因 try 内断言错误被吞而保留为唯一 `FAKE`。当前工作区另含本轮以外的分析器、Skill 与路线图改动，本轮均予以保留。

## 2026-10-24 dsh-qa 与 deepseek-harness 重复审计及 callback 置信度修正

使用构建后的 CLI 对 `/Users/nao.deng/awsomeCode/dsh-qa` 完整静态审计：315 个回调，45 个 WEAK、270 个 UNASSESSED、0 个 FAKE/INVALID；发现仅为 E2E003 可见性提示 10 项和 E2E005 selector 提示 250 项。抽查 `test/e2e/assistant.spec.js`，均是源码可见的可访问性与 class/id selector 提示，符合规则定义。

`deepseek-harness` 优化前完整报告提取 28,361 个回调，297 个 FAKE、761 个 WEAK、27,303 个 UNASSESSED、0 个 INVALID。源码复核确认 `withDefaultWeb(test, callback)` 内可见断言不能证明导入 wrapper 一定调用 callback，按 UT001 WEAK 处理；导入的 `assertFixtureInventory` 实现在 target 的 `scaffold.ts` 中确实调用 Vitest expect，但本工具不跨模块分析，按 WEAK 处理；Jest/Vitest 中静态绑定的 `node:assert` 则应识别为断言。修正后对相关 6 个代表文件重新静态审计：4 个 wrapper/helper 文件共显示 5 个 UT001 WEAK，两个 Node assert 文件无 UT001。优化后没有再次运行 deepseek-harness 的 28,361 回调全量扫描，故不把优化前聚合数冒充为最新计数。

针对新增的不透明 callback 降级逻辑，发现兜底路径会把明确不会运行的 `fast-check numRuns: 0`、空数组遍历和已知 Promise settlement 未选中的 handler 也降为 WEAK。新增回归先观察到 3 项预期失败，再将这三类可确定未执行 callback 排除在不确定回调证据之外；动态或未知 callback 仍保持 WEAK。另将 E2E006 基准期望从 FAKE 更新为 WEAK：其 try 中只有 `page.goto`，断言位于 catch 之后，符合“try 内没有可识别断言则为 WEAK”的规则边界。

验证：`npm test` 通过 23 个文件、382 项；lint、typecheck、build、12/12 benchmark、变更文件 Prettier 检查和 `git diff --check` 通过。`npm run format:check` 仍仅因本机忽略的 `.impeccable/hook.cache.json` 未通过，该缓存未修改。`node dist/cli.js review benchmarks --format json` 审计 44 个回调，得到 12 个 FAKE、18 个 WEAK、14 个 UNASSESSED、0 个 INVALID；退出码 1 是合成 fixture 含 FAKE finding 的预期行为。目标仓库只做静态审计，没有运行其测试。

边界：deepseek-harness 优化后的验证覆盖受本轮规则影响的代表文件，没有刷新完整扫描总数；所有报告只表示源码证据，`WEAK`、`UNASSESSED` 和 Trust Score 都不代表运行效果或整体质量。

## 2026-10-25 重复审计与配置对象 callback 降级

再次使用构建后的 CLI 静态审计两个目标仓库。`dsh-qa` 仍为 315 个回调、45 个 WEAK、270 个 UNASSESSED、0 个 FAKE/INVALID；报告与上一轮优化后的报告逐字段一致。抽查 `assistant.spec.js` 中的 E2E003 可见性和 E2E005 class/id selector 提示，符合规则的有限语法边界。`deepseek-harness` 全量报告仍提取 28,361 个回调，统计 69 个 FAKE、965 个 WEAK、27,327 个 UNASSESSED、0 个 INVALID；相比上一份完整报告的 297 个 FAKE、761 个 WEAK、27,303 个 UNASSESSED，确认先前对不透明和确定不执行 callback 的处理显著改变了分类分布。报告路径为 `/private/tmp/deepseek-harness-auditor-repeat-20261024.json`。

AI 复核全量报告的 UT001 后发现剩余误判：当断言位于 `runLoaderSmoke({ inspect() { expect(...) } })` 这类直接传入函数调用的对象字面量属性或方法时，遍历器此前只把直接作为调用参数的函数识别为不透明 callback，导致 UT001 错报 FAKE。现在这类对象属性/方法 callback 归为不确定证据并降为 WEAK，不推断被调用。UT001 和 E2E001 分别增加回归覆盖方法声明与箭头函数属性。

RED/GREEN：新增两项回归先观察到期望 WEAK、实际 FAKE；实现后聚焦测试通过。构建后重新静态审计 `session-format-guard.expected.e2e.ts`、`render-tools.e2e.ts`、`office.expected.e2e.ts`、`docx-validation.e2e.ts` 和 `visual-intent.e2e.ts`，5 个文件共 7 个相关 UT001 均为 WEAK、0 个 FAKE。deepseek-harness 全量扫描耗时超过一小时；本次对象属性 callback 修正后未再跑 28,361 个回调的全量扫描，因此上述完整汇总是修正前的结果。

验证：`npm test` 通过 23 个文件、384 项；`npm run lint`、`npm run typecheck`、`npm run build`、所有变更文件 Prettier 检查和 `git diff --check` 通过。`npm run format:check` 仍只因被本机 `.git/info/exclude` 忽略的 `.impeccable/hook.cache.json` 格式问题退出 1，缓存未修改。benchmark CLI 静态审计 44 个回调，得到 12 个 FAKE、18 个 WEAK、14 个 UNASSESSED、0 个 INVALID；退出码 1 是 fixture 存在 FAKE finding 的预期行为。没有运行两个目标仓库的测试。

边界：deepseek-harness 全量统计在最新 callback-property 修正前采集；修正后只验证受影响的真实文件与审计器回归。目标项目审计仍是只读静态源码分析，不代表其测试运行结果、覆盖率或质量。

## 2026-10-27 PR #18 gate 范围与子目录变更选择修正

复核 GitHub Actions run `40439674535`：构建通过，opt-in gate 以退出码 `1` 阻断。按其 base SHA `70c8eec61702c39b5d31f74550ec069aa4a71a35` 重放时，根目录审计提取 218 个回调、报告 3 个 FAKE 和 6 个 WEAK；全部 finding 都位于 `benchmarks/v1` 的刻意负向契约 fixture。FAKE-only gate 按策略工作，但不应把验证规则行为的 benchmark 样例作为仓库测试门禁输入。

将 advisory 与 opt-in gate reference workflow 的输入目录限定为 `tests/`。这暴露出 `review <subdirectory> --changed-since` 会把仓库根相对的 Git 路径错误地再拼到子目录下；改用 `git rev-parse --show-cdup` 得到相对仓库根，并保持调用方路径形式。先观察到子目录回归测试失败，再完成修正并观察聚焦测试通过。

修复后以同一 base SHA 静态审计变更的 `tests/`：213 个回调、0 个 finding；decision envelope 生成成功，FAKE-only gate 退出码 `0`。验证：`npm test` 通过 23 个测试文件、385 项；lint、typecheck、build、变更文件 Prettier 和 `git diff --check` 通过。全仓 `npm run format:check` 仍因本机忽略的 `.impeccable/hook.cache.json` 格式问题退出 `1`，该缓存未修改。目标项目测试没有执行；workflow 只审计源码。

## 2026-10-27 README、仓库简介与 Topics 整理

将英文和中文 README 重排为项目定位、能力边界、结果解释、快速开始、常用工作流、文档导航和贡献入口；移除入口页中过细的规则实现枚举，保留 `FAKE`、`WEAK`、`UNASSESSED`、退出码、advisory 与 FAKE-only gate 边界。同步更新 `package.json` 简介。

GitHub 上 `naodeng/ai-test-auditor` 和 `AI-Native-QA-Lab/ai-test-auditor` 的简介与 Topics 已统一为 source-only static analysis 定位及 10 个技术/用途主题。通过独立临时克隆核实，两边远端 `main` 当前都指向 `b8025df`；该提交比本地工作区的 `d981573` 多 1 个合并提交，并已包含 Node `node:test` 支持。本地 `.git` 元数据不可写；本次提交/推送经用户明确授权后在临时克隆中完成，只包含本轮四个目标文件。

验证：`tests/docs-contract.test.ts` 通过；`npm test` 通过 23 个文件、385 项；lint、typecheck、build、README/`package.json` Prettier 和 30 个本地 Markdown 链接检查通过。`node dist/cli.js review benchmarks --format json` 提取 44 个回调，报告 12 个 `FAKE`、18 个 `WEAK`、14 个 `UNASSESSED`；退出码 `1` 是 fixture 中存在确定性 finding 的预期结果。全仓 `npm run format:check` 只因本机 `.git/info/exclude` 忽略的 `.impeccable/hook.cache.json` 格式问题退出 `1`，该缓存未修改。

## 2026-12-18 v1.2.2 与 v1.3 优化计划

根据本轮代码审查，将正确性、安全、静态分析与验证改进整理为 8 个 Epic 和 30 个任务。中英文 Roadmap 保持编号、优先级、依赖和验收标准一致。v1.2.2 保留公开 JSON 与退出码，测试身份契约及其迁移留待 v1.3 独立设计批准后实施。同行测试和外部 Helper 的归属缺陷在该任务完成前仍存在。

已将 30 张任务卡和 8 张 Epic 卡同步到 [AI Test Auditor Roadmap](https://github.com/users/naodeng/projects/3)。跨版本 Epic 以 v1.3 作为收尾版本，正文标明涉及的任务。卡片 Status 均为 Todo，设计卡的 Roadmap status 为 Ready for design，其余为 Backlog。证据状态均为 Not started。已有卡片及其状态保留。

本次只更新计划与文档，未实现规则或发布版本。验证使用临时干净副本，运行 `npm test`、lint、typecheck、format:check、build、benchmark 和普通 review。385 项测试通过，benchmark 通过，review benchmarks 预期退出 1。另检查双语任务编号、依赖存在性和无循环，运行 `git diff --check`。最终 Project 字段核对结果见本轮交付说明。

## 2026-12-18 Roadmap 验收与依赖补充

对照原始 Review，补充 v1.2.2 和 v1.3 的版本门槛、任务风险与人日估算、阶段安排、CLI 退出码矩阵及视觉验收要求。明确同行与 Helper 归属在 v1.2.2 的发布决策，默认要求完整契约通过，未修复时须取得明确例外或调整发布计划。v1.3 仍须完成归属修复。逐任务估算合计 28.5–45 人日，原阶段粗估为 31–48 人日，排期前复核差异。

已更新 [AI Test Auditor Roadmap](https://github.com/users/naodeng/projects/3) 中原有的 30 张任务卡与 8 张 Epic 卡，逐张重新加载核对正文标记和版本、证据状态、风险及类型。未新增卡片或修改卡片状态。两种语言的任务编号、优先级、风险、估算和依赖一致，依赖无环且均通向 TASK-030。

本轮只完善计划和文档，未实施规则或发布版本。使用临时副本运行测试、lint、类型、格式、构建和 Benchmark，385 项测试通过，Review 审计 benchmark 预期返回 1。验证使用 Node.js 26，未运行 Node.js 20 或远端 CI。

## 2026-12-19 Roadmap 再审与执行路径修正

再次对照原始方案、审计与报告实现，补充 TASK-031，专门处理 v1.2.2 的兼容归属修复。TASK-002 先验证 v1 是否能无损表达归属。无法表达时须记录反例并取得明确发布例外或调整计划，v1.3 仍须完成身份迁移。版本拆分现为 v1.2.2 的 10 项和 v1.3 的 21 项。

修正评分口径，FTR 分母包含独立 Parser 诊断审计项。报告任务先建立覆盖归属、范围和评分的 HTML 原型，再完成视觉验收。补充输入别名、筛选排除、临时文件创建失败、基准多重集合比较、Node.js 20 CI 证据和双语 Skill 检查。逐任务暂估合计 29–47 人日，更新阶段粗估为 31.5–50 人日，排期前复核差异。

双语计划的任务编号、版本、优先级、风险、估算、依赖和 Epic/阶段归属已自动核对。TASK-030 的依赖覆盖全部前置任务，且无循环。业务实现未修改。

以相同路径和行号静态审计两份 Helper 函数体互换的源码，得到完全相同的 v1 tests、findings、summary，实际 UT002 归属分别为 a 和 b。该反例说明仅凭 v1 快照无法完整恢复归属。反例源码仅由静态分析器读取，未执行。另复现同行与 Helper 的 Decision/Gate 错误、API010 误报、非法规则组合被接受和报告覆盖输入。

验证使用隔离副本，Node.js 26 下测试 23 个文件、385 项通过，lint、typecheck、format:check、build、benchmark 和 git diff --check 通过。普通 review benchmarks 预期退出 1。353 个本地 Markdown 链接无缺失，31 项任务的双语元数据、依赖无环、阶段与 Epic 归属通过检查。Node.js 20 和远端 CI 为 NOT_RUN。
身份设计同时评审共享证据的归属、去重和评分影响。发布例外须记录场景、缓解、负责人和到期时间。本轮 Project 卡片修订尚未同步。

## 2026-12-19 v1.2.2 首批实施

已在本地实施 TASK-004 至 TASK-009、TASK-012，并完成 TASK-001 的复现与明确场景回归。报告写入先检查输入、已发现测试及显式配置、策略、基线和证据文件的路径与文件系统别名，再通过同目录独占临时文件写入和重命名。预期文件系统错误返回 2，意外错误继续传播。API010 仅报告有静态接收者与 await 证据的请求吞错；规则目录声明合法结果组合，分析器、快照和 Benchmark 共用目录。Audit 与 decision 共用分类与汇总公式。

先以聚焦测试观察报告覆盖、非法结果、API010 误报及读取错误的 RED，再运行对应的 `npm exec -- vitest run tests/cli.test.ts tests/core/api010.test.ts tests/core/audit-input-errors.test.ts tests/core/decision.test.ts tests/core/benchmark.test.ts` 验证 GREEN。另以 `tests/core/report-write-errors.test.ts` 和 `tests/cli.test.ts` 观察意外写入错误及含空字节路径的 RED，修复后重跑通过。汇总重构先观察缺少模块的 RED，再以 `tests/core/summary.test.ts` 验证 GREEN。

`npm run build` 后运行 `node tests/reproductions/ownership.mjs`：同行 WEAK 的 review/decision/gate 为 0/2/2，文件级及共享 helper 为 1/2/2；命名回调与嵌套套件为 1/0/1。交换同一行的 helper 函数体后，v1 快照仍完全相同而真实归属不同。脚本预期退出 1。上述源码仅由静态分析器读取。

TASK-002 的[中英文身份契约草案](../test-identity.md)提出显式 opt-in v2、按注册位置生成 ID、逐 owner 记录证据和迁移矩阵，待独立审批。TASK-031 仍阻塞；未批准 v1.2.2 发布例外，须记录负责人、缓解与到期时间或调整计划。TASK-003 未实现。

[GitHub Project](https://github.com/users/naodeng/projects/3) 已逐张刷新核对 TASK-001、002、004 至 009、012、031 的进度与证据。完成状态仅指本地验证，改动尚未提交或发布；002 和 031 标记阻塞。远端 CI 和 Node.js 20 未运行。

## 2026-12-20 FAKE 规则复核与 AST 复用

本地完成 TASK-010、TASK-013 和 TASK-014。逐条复核 FAKE 所需证据，收紧相等断言、catch/finally、直接丢弃的 expect、零计数 guard 和请求吞错等判断。补充不可达分支、遮蔽、方法替换、异步等待和跨框架注册的正反回归。规则决策记录于双语 FAKE 复核文档。

先运行 `npm exec -- vitest run tests/core/fake-boundaries.test.ts tests/core/api010.test.ts --reporter=dot`，观察到 24 项预期失败。修复后聚焦回归通过。AST 复用与逐文件评估分别通过 `tests/core/parsed-source-reuse.test.ts` 和 `tests/core/file-analysis-lifetime.test.ts` 观察 RED，再实现并验证 GREEN。语料回归比较复用和重新解析时的完整公开结果，内部 AST 不进入序列化输出。

使用 `npm run build` 和 `node benchmarks/performance/run.mjs --repetitions 1 --timeout-ms 300000 --output benchmarks/performance/after-ast-reuse-2026-12-20.json` 复测 16 组负载。全部通过，每文件一次主 AST 创建。基线与复测的耗时和峰值内存见双语性能文档。复测还包含基线之后的可达性修正，单次数据无法估计波动或单独归因于 AST 复用。

TASK-011 已形成覆盖 31 个目录 ID 的双语适用范围草案，待评审并记录延期或获批变更决定。现有默认行为保持不变。TASK-002 的身份契约仍待独立审批，TASK-031 的 v1 归属歧义仍阻塞发布决策。

本轮 `npm test` 通过 35 个文件、502 项。lint、typecheck、build、benchmark 和 `git diff --check` 通过。全仓格式检查初次发现基线 JSON 和 Skill 示例排版问题，已整理并重新检查。普通 review benchmarks 退出 1，结果为 44 个回调、12 个 FAKE、16 个 WEAK、16 个 UNASSESSED、0 个 INVALID。Node.js 20 和远端 CI 为 NOT_RUN。改动仅在本地，尚未提交或发布。

## 2026-12-21 分析复用、发现范围与回归语料

本地完成 TASK-015 至 TASK-018、TASK-020、TASK-021 和 TASK-023。测试级遍历与断言事实仅在当前评估中缓存。遍历、回调执行和本地 Helper 可达性分离。变更文件成员判断改用 Set，临时 Git 仓库测量后保留原扫描顺序。识别为 Node 框架的文件支持仅回调、Options、命名和空名称注册，未知包装函数保持未识别。

聚焦测试先观察到缓存重复遍历、筛选重复查找、Node 注册及提取范围的预期失败。修复后对应测试通过。TASK-015 的 16 组负载记录单次耗时、峰值 RSS 和遍历次数。TASK-015 和 TASK-016 各有 36 组语料与类型的完整输出比较，结果与各自之前的构建一致。单次测量不足以估计波动，详见[性能记录](../zh/performance-baseline.md)。

按路径审计新增可选 `scope` 元数据，区分发现、筛选、解析、候选注册、提取回调和诊断数量。参数化运行实例不展开。严格 JSON 消费方需允许新增字段，Decision 投影仍使用原有白名单。聚焦回归覆盖空目录、筛选、未解析回调、多条 Parser 诊断与退出码。该元数据不改变 Finding、评分或门禁输入。

Benchmark 扩至 42 组，31 个规则 ID 均有正反样例。新增 16 个带来源记录的合成回归用例。最初将无效 Parser 样例命名为测试文件，导致普通目录审计返回 2。修复后使用显式 `*.fixture.ts` 路径供 Benchmark 读取，普通审计仍按支持的测试文件名扫描。样例源码从未执行。

TASK-011 复核 31 个目录 ID 的适用矩阵。TASK-019 延期自动 API 推断，保留现有默认行为和显式类型覆盖。路由回归覆盖请求 Fixture、同名普通对象、混合框架和 Parser 诊断。身份契约仍待 TASK-002 独立审批，TASK-031 和 TASK-003 尚未实施。

本地 Node.js 26.15.1 下，`npm test` 通过 45 个文件、519 项，lint、typecheck、format:check、build、benchmark 42/42 和 `git diff --check` 通过。普通 `review benchmarks` 返回预期的 1，提取 74 个回调，报告 23 个 FAKE、29 个 WEAK、22 个 UNASSESSED 和 0 个 INVALID。双语 31 项任务元数据及依赖无环检查通过。Node.js 20 和远端 CI 为 NOT_RUN。

[GitHub Project](https://github.com/users/naodeng/projects/3) 已逐张刷新核对 TASK-011、015、016、017、018、019、020、021 和 023。卡片中的完成状态指本地验证，改动尚未提交或发布。

## 2026-12-23 Epic 状态与证据同步

已在 [GitHub Project](https://github.com/users/naodeng/projects/3) 更新并逐张重新加载核对 E1 至 E6 的正文与字段。E1 和 E6 因身份契约及其后续任务仍阻塞。E2 至 E5 的任务已有本地验证证据，证据字段为 Validated，Epic 保持 In progress，等待适用版本决策后关闭。E7 和 E8 未变更。

TASK-002 的独立身份契约批准仍未取得，TASK-031、003 及依赖它们的工作继续保留。未批准 v1.2.2 发布例外。项目代码和文档尚未提交或发布，远端 CI 和 Node.js 20 仍为 NOT_RUN。

复验通过 Node.js 26.15.1 下的 `npm test`（45 个文件、519 项）、lint、typecheck、format:check、build、benchmark（42/42）和 `git diff --check`。普通 `review benchmarks` 按预期返回 1，提取 74 个回调，包含 23 个 FAKE、29 个 WEAK、22 个 UNASSESSED 和 0 个 INVALID。

## 2026-12-24 v1.2.2 与 v1.3 本地实施及验收同步

按已批准的身份契约完成 opt-in v2 身份和归属链路，默认 v1 输出保持原样。TASK-003 覆盖 Review JSON、Envelope 投影、Decision、Gate 和 Benchmark。TASK-022 将基准 Manifest 迁移到 v2，保留 v1 reader，验证错 owner、遗漏、多余、重复、共享 Helper 和可选证据偏移。新增共享断言用例后，`npm run benchmark` 通过 43/43。v1.2.2 发布例外仍未批准，TASK-031 继续阻塞。

TASK-026 至 TASK-029 本地完成。文本和 HTML 报告先呈现审计范围及分类数量，再说明评分；opt-in v2 HTML 可从 Finding 导航到所属测试和证据，并提供转义后的源码片段。已按批准原型在相同数据、状态和视口下比较桌面、移动端及 Parser 页面，截图保存在 `docs/prototypes/`。双语 README、架构、需求、规则、上下文、Roadmap、Skill 和 Prompt 已同步。TASK-024 已把 Benchmark 加入本地 CI 验证命令，但 Node.js 20 与远端 CI 仍为 NOT_RUN，TASK-030 不得关闭。

TDD 记录包含 `tests/core/benchmark-ownership.test.ts` 对遗漏 owner 检查的 RED、`tests/report-ownership.test.ts` 对零分母解释和报告顺序的 RED。修正后相关回归及全量套件通过。此次补充 `process` 和 `URL` 的显式 Node 模块导入，并整理全部 Prettier 标记文件。

本地 Node.js 26.15.1 下 `npm test` 通过 52 个文件、576 项；lint、typecheck、format:check、build、benchmark（43/43）和 `git diff --check` 通过。普通 `node dist/cli.js review benchmarks --format json` 退出 `1` 是刻意包含 FAKE finding 的预期结果，审计摘要为 76 个测试、25 个 FAKE、29 个 WEAK、22 个 UNASSESSED、0 个 INVALID。没有运行 Node.js 20 或远端 CI。

复核 TASK-024 命令文档时发现根级 `AGENTS.md` 和中英文贡献指南列出 build 与 review 检查，但遗漏了 CI 中已运行的 `npm run benchmark`。已在三处补充相同本地命令，避免贡献者跳过 43 组 corpus conformance 检查。该变更只涉及命令清单，benchmark 合约与 CI 工作流不变。

PR 前的规格与标准审查发现，默认 v1 Review JSON 仍序列化了新增 `scope`，与已批准的 v1 原形兼容契约冲突。先运行 `npm exec -- vitest run tests/core/identity-v2.test.ts`，观察到 1 项预期失败，具体为 v1 JSON 意外包含 `scope`；保留内部 scope 和文本报告，并将 JSON 投影限制为 v2 后，`npm exec -- vitest run tests/core/identity-v2.test.ts tests/core/extraction-scope.test.ts` 通过 2 个文件、14 项。中英文架构和 TASK-020 已澄清该边界。

标准审查还发现中英文 Skill 各重复一段版本化报告说明，且中文 Skill 链接到英文规则边界。已去重并新增中文边界参考。

此前身份实现的 RED/GREEN 命令也已从本轮会话记录复核并补全：先运行 `npm exec -- vitest run tests/core/identity-v2.test.ts --reporter=verbose`，CLI 尚不支持 v2 时 2 项失败、1 项通过；实现后同命令通过 1 个文件、3 项。随后运行 `npm exec -- vitest run tests/core/identity-v2.test.ts tests/github-reference-workflow.test.ts --reporter=dot`，观察到 5 项版本投影预期失败；修正后 `npm exec -- vitest run tests/core/identity-v2.test.ts tests/core/identity-decision.test.ts tests/github-reference-workflow.test.ts --reporter=verbose && npm run typecheck` 通过 3 个文件、25 项及 typecheck。

Benchmark ownership 与报告摘要先运行 `npm exec -- vitest run tests/report-ownership.test.ts tests/core/benchmark-ownership.test.ts tests/ci-validation.test.ts --reporter=dot`，观察到 2 项失败、14 项通过；同命令在修复后通过 3 个文件、16 项。报告视觉顺序的 RED 命令为 `npm exec -- vitest run tests/report-ownership.test.ts --reporter=dot`，观察到 1 项失败；`npm exec -- vitest run tests/report-ownership.test.ts tests/reporters.test.ts tests/core/identity-v2.test.ts` 后续通过 3 个文件、37 项。

[GitHub Project](https://github.com/users/naodeng/projects/3) 已逐张更新并重新加载核对 TASK-002、003、022、024–031 与 E1、E6、E7、E8。完成卡表示实现或验证完成，不表示版本已发布。TASK-024 已待远端 CI 证据；TASK-030 与 TASK-031 仍受发布门槛阻塞。

## PR #19 与远端 CI 验收

已将本地改动提交为 `493cbfe64c166803acfc749438ed015b33fc7792` 并推送到 `codex/v1.2.2-v1.3-static-audit`，创建指向 `main` 的 [PR #19](https://github.com/AI-Native-QA-Lab/ai-test-auditor/pull/19)。PR 保持 open，未合并。

PR 的 GitHub Actions run 66 在 Node.js 20 下通过：`npm ci`、测试、lint、typecheck、format check、build、43 组 benchmark 与普通 benchmark review 退出码检查均通过。独立 Audit Reference 与 Audit Gate Reference workflow 也通过。[CI run](https://github.com/AI-Native-QA-Lab/ai-test-auditor/actions/runs/51497094064) 为 TASK-024 提供远端证据。TASK-030 和 TASK-031 仍等待 v1.2.2 发布门槛与例外决策，不作发布或合并处理。

TASK-031 的可表达 v1 路径、保守拒绝行为与相同快照反例已有[聚焦回归](../../tests/core/identity-v1-compatibility.test.ts)，完整 0/1/2 CLI 链路由[回归矩阵](../../tests/core/cli-chain.test.ts)覆盖。Roadmap 标记该验收为完成；发布决策仍未获批准，v1.2.2 与 TASK-030 继续阻塞。

## TASK-031 拒绝歧义 v1 归属

复核发现，v1 Decision 对同一行匹配多个测试记录的 finding 会重复用于分类，仍可能接受无法确定 owner 的 envelope。现在每条 v1 非 Parser finding 必须按文件和源码行范围唯一匹配一条测试记录；零条或多条匹配都会使 Decision 和 Gate 返回 `2`。不修改 v1 Review JSON 字段，也不改变无歧义输入的 `0`/`1`/`2` 结果。

TDD：先在 `tests/core/cli-chain.test.ts` 增加两个同一行测试共享 FAKE Helper 的端到端用例，运行 `npm exec -- vitest run tests/core/cli-chain.test.ts --reporter=dot`，观察到 1 项失败、8 项通过：Decision 实际返回 `0`，预期为 `2`。实现唯一行范围匹配并更新 `tests/core/identity-v1-compatibility.test.ts` 后，运行 `npm exec -- vitest run tests/core/cli-chain.test.ts tests/core/identity-v1-compatibility.test.ts --reporter=dot`，两个文件、18 项通过。

完整本地验证：`npm test` 通过 52 个文件、577 项；`npm run lint`、`npm run typecheck`、`npm run format:check`、`npm run build` 和 `git diff --check` 通过。`npm run benchmark` 通过 43/43。构建后 `node dist/cli.js review benchmarks --format json` 按预期返回 `1`，汇总 76 个测试、25 FAKE、29 WEAK、22 UNASSESSED、0 INVALID；默认 v1 JSON 的 `scope` 为 null。

边界：相同 v1 tests、findings 和 summary 仍不能证明 Helper 调用图所有权；新的校验会拒绝歧义快照而不猜测 owner。TASK-031 发布决策仍待批准，v1.2.2 与 TASK-030 继续阻塞。

## 2026-12-24 Roadmap、PR 与 Project 证据同步

复核发现双语 Roadmap 摘要仍引用较早的 CI run 68，并称测试归属和 CLI 链路待验证，与 TASK-031 已完成的唯一匹配修复不一致。现已同步英文与中文摘要：记录 v1 Decision/Gate 对零个或多个文件/行范围匹配的拒绝行为、保留 v1 JSON 结构、opt-in v2 ownership 链路证据及共享 Helper 发布限制。

PR #19 描述已更新至提交 `17b43c70feff6cee6b906ea7331485b920ab5d8c`，包含本地 577 项测试及 lint、typecheck、format、build、benchmark 43/43 证据。Node.js 20 的 GitHub Actions CI run 70、Audit Reference run 12、Audit Gate Reference run 11 均通过。GitHub Project 的 TASK-031 与 TASK-030 卡片已追加中英文实现/验证说明，字段保持 `In Progress / Blocked / Blocked`；TASK-031 发布决策仍未批准，TASK-030 继续阻塞。PR 保持 open 且 unmerged，没有发布或合并操作。

## 2026-12-24 Roadmap 验收矩阵对齐

逐项复核 v1.2.2 与 v1.3 的里程碑验收标准，对已有 task 证据的安全修复、API010、快照契约、验证、完整归属/CLI 矩阵、规则与 Benchmark、性能、发现范围以及报告/双语材料标记完成。v1.2.2 发布决策、TASK-031 的共享 Helper 例外或修订计划，以及 TASK-030 版本结论继续未完成。

TASK-025 增加同行测试共享 FAKE Helper 的退出码行：Review `1`、Decision `2`、Gate `2`；移除“TASK-003 完成后再验证”的过期说明。TASK-024 的远端验收证据更新为提交 `85203fc` 的 Node.js 20 CI run 72。上述变更只校准计划状态与说明，不修改运行行为；双语 Roadmap 的验收项和退出码表保持对应。

## 2026-12-31 v1.5 证据投影切片本地实施

在 `src/core/evidence.ts`、`src/cli.ts` 和 `src/reporters.ts` 本地实施 v1.5 证据投影切片：

- `validateEvidenceSubjects` 对全部外部证据记录的 `subject.testId` 执行失败关闭校验，未知 `testId` 抛出 `EvidenceError`。
- `ata review` 新增可重复参数 `--evidence <path>`，要求 `--schema-version 2`，并将全部证据路径纳入 `protectReportInputs` 输出碰撞保护；`EvidenceError` 统一映射为退出码 `2`。
- `--format text` 允许在提供 `--evidence` 时配合 `--schema-version 2` 输出中英文独立的 `External evidence` / `外部证据` 章节（按 `kind` 分组展示 producer、confidence、provenance、testId 与 summary，空记录 envelope 展示明确提示）；未传 `--evidence` 时文本输出保持逐字节不变。
- `--format json` 保持逐字节不变（绝不嵌入外部证据），退出码严格由静态 `result.summary` 决定；`--format html` 与 `--evidence` 组合显式抛出 `EvidenceError` 并退出 `2`（HTML 证据投影仍后置）。

TDD：先编写 `tests/core/evidence-projection.test.ts` 并运行 `npx vitest run tests/core/evidence-projection.test.ts`，观察到 7 项预期 RED 失败（缺少 `validateEvidenceSubjects` 与未知参数 `--evidence`）；完成实现后同命令通过 7/7 GREEN。双语 `evidence-contract.md` 与 `roadmap.md` 已同步更新。
