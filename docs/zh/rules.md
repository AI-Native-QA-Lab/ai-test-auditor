<div align="right"><a href="../rules.md">English</a> · <strong>简体中文</strong></div>

# 规则目录

目录共包含 31 个稳定 rule ID：10 个 Unit、10 个 API、10 个 E2E，以及 1 个 parser 规则。
代码目录列出每个 ID 允许的分类、严重性和置信度组合。分析引擎与快照读取器校验完整组合；下表概述触发条件和边界。

## 如何理解发现项

发现项均是局部语法证据，置信度与具体模式相匹配。信息说明观察到的模式，不证明整个测试或应用必然有缺陷；修复建议应作为人工审查的起点。

| ID        | 分类        | 严重性             | 确定性触发条件                                                                                                                                                                                                                | 不证明                                                               |
| --------- | ----------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| UT001     | FAKE / WEAK | CRITICAL / WARNING | Unit/Jest/Vitest/Node `node:test` 回调没有可识别的 `expect(...)` 或已绑定的 `node:assert`；同文件 helper callback 只有在被直接调用时才计入。只在不透明或条件 callback 中出现的断言，以及断言式导入 helper 调用，报告为 WEAK。 | 没有断言的测试在其他机制下永远无价值。                               |
| UT002     | FAKE        | CRITICAL           | 正向等值 matcher 或 Node 等值断言比较相同基本字面量。排除取反及其他比较方法。                                                                                                                                                 | 每个常量断言在完整套件中都无帮助。                                   |
| UT003     | FAKE / WEAK | CRITICAL / WARNING | 正向等值 matcher 或 Node 等值断言比较 TypeScript AST 结构相同的表达式。新身份、调用、属性读取、类型转换、修改等可能产生不同值的求值为 WEAK。                                                                                  | 相同源码文本总会产生相同值。                                         |
| UT008     | FAKE / WEAK | CRITICAL / WARNING | 可达断言失败能传至空 catch 或仅日志的 catch 时为 FAKE。异步 matcher 必须直接等待。中间 catch 和覆盖控制流的 finally 保持 WEAK。                                                                                               | 任何空 catch 或仅日志的 catch 都会吞掉测试失败。                     |
| UT011     | WEAK        | WARNING            | matcher 或 Node 原生比较断言两侧使用相同 callee 和相同结构参数；重复调用可能有副作用或返回不同值。                                                                                                                            | 重复调用在所有上下文中都无效。                                       |
| UT004     | WEAK        | WARNING            | 所有直接断言都只使用无参数 `toBeDefined` 或 `toBeTruthy`。                                                                                                                                                                    | 存在性或真值永远不是预期的单元契约。                                 |
| API001    | WEAK        | WARNING            | 所有识别到的断言只检查 `response.status` / `statusCode`。                                                                                                                                                                     | 状态码断言对该接口一定不充分。                                       |
| API002    | WEAK        | WARNING            | 所有直接断言都只用存在性 matcher 检查 `response.body` / `response.data`，也包括单参数 Node `assert` / `assert.ok`。                                                                                                           | body/data 存在性一定不足以验证接口。                                 |
| E2E001    | FAKE / WEAK | CRITICAL / WARNING | Playwright 回调没有识别到 `expect` 断言；同文件 helper callback 只有在被直接调用时才计入。只在不透明或条件 callback 中出现的断言，以及断言式导入 helper 调用，报告为 WEAK。                                                   | 仅动作的 journey 不能用于准备或探索。                                |
| E2E002    | WEAK        | WARNING            | 所有 Playwright 断言都使用 `toHaveURL`。                                                                                                                                                                                      | 只检查 URL 永远不能作为充分的 journey 结果。                         |
| E2E003    | WEAK        | WARNING            | 所有直接断言都使用无参数 `toBeVisible`。                                                                                                                                                                                      | 可见性永远不是预期的 journey 结果。                                  |
| E2E004    | WEAK        | WARNING            | `page.waitForTimeout` 使用数值字面量。                                                                                                                                                                                        | 每个固定等待都可避免。                                               |
| PARSER001 | INVALID     | WARNING            | TypeScript 为选中的测试文件报告源码 parser 诊断。                                                                                                                                                                             | 测试在框架运行时一定失败或无效。                                     |
| UT012     | FAKE        | CRITICAL           | 回调直接丢弃没有 matcher 的 expect 调用。返回的本地 poll factory 按静态已知调用点检查。                                                                                                                                       | 回调没有其他有用副作用。                                             |
| UT013     | FAKE        | CRITICAL           | 无条件 expect.assertions(0) 与框架 matcher 直接位于同一回调中。排除条件 matcher 和 Node 断言。                                                                                                                                | 每个断言计数保护都不正确。                                           |
| UT014     | WEAK        | WARNING            | 所有直接断言都只验证 mock 交互。                                                                                                                                                                                              | 交互断言永远不能构成有效单元契约。                                   |
| UT015     | WEAK        | WARNING            | 所有直接断言都只使用 snapshot matcher。                                                                                                                                                                                       | snapshot 永远不能作为有效回归契约。                                  |
| API003    | WEAK        | WARNING            | 所有直接断言只验证 `response` 对象存在。                                                                                                                                                                                      | response schema 或业务状态一定错误。                                 |
| API004    | WEAK        | WARNING            | 所有非取反的 body/data 比较都使用 request-like 值，也包括 Node 深比较断言。                                                                                                                                                   | 接口一定没有转换或持久化请求。                                       |
| API005    | WEAK        | WARNING            | 所有 body/data 断言都只检查属性存在。                                                                                                                                                                                         | 属性值一定错误。                                                     |
| API006    | WEAK        | WARNING            | 所有直接断言都只验证 `response.headers` 存在。                                                                                                                                                                                | response headers 一定错误或不充分。                                  |
| API007    | WEAK        | WARNING            | 所有直接断言都只检查 response content-type 元数据。                                                                                                                                                                           | response body 或业务状态一定正确。                                   |
| API008    | WEAK        | WARNING            | 所有直接断言都只检查 response request 的 method 或 URL 元数据。                                                                                                                                                               | API 行为一定正确。                                                   |
| API009    | WEAK        | WARNING            | 所有 body/data 比较都只检查空对象、空数组或零长度；取反的非空检查不会命中。                                                                                                                                                   | 空结果一定不是预期业务结果。                                         |
| API010    | FAKE        | CRITICAL           | 来自 Playwright request fixture 或导入 axios 的可达已 await 请求被空 catch 或仅日志的 catch 捕获。排除已改写的方法和覆盖控制流的 finally。                                                                                    | 错误一定非预期。排除未绑定、被遮蔽和未 await 的请求。                |
| E2E005    | WEAK        | WARNING            | `page` 或可静态追溯的 Page/Locator/FrameLocator 调用链将使用 class、id、裸 tag、XPath 或 CSS 结构的 selector 字面量传给 `locator`、`$` 或 `$$`。                                                                              | 实际应用中的 selector 一定不稳定。                                   |
| E2E006    | FAKE / WEAK | CRITICAL / WARNING | 可达断言失败能传至空 catch 或仅日志的 catch 时为 FAKE。异步 matcher 必须直接等待。传播不确定时保持 WEAK。                                                                                                                     | 没有断言时，被捕获的错误一定非预期；导航、清理或探测可能是有意行为。 |
| E2E007    | WEAK        | WARNING            | Playwright 断言位于 journey callback 内的 `if`、条件表达式或短路条件分支；只控制测试注册的外层条件不会触发此规则。                                                                                                            | 条件一定无效或每条路径都必须使用相同断言。                           |
| E2E008    | FAKE        | CRITICAL           | 直接调用的已识别异步 Playwright matcher 表达式没有 await。                                                                                                                                                                    | 自定义封装或 `Promise.all` 一定错误处理了 promise。                  |
| E2E009    | WEAK        | WARNING            | 明确的 page action（如 `goto` 或 `click`）没有直接 await，或其结果赋给了从未读取的局部变量；仅作为简单赋值目标不算读取。                                                                                                      | 后续步骤一定与该 action 发生竞争。                                   |
| E2E010    | WEAK        | WARNING            | 所有非取反的直接断言都只检查空文本或空属性值。                                                                                                                                                                                | 空 UI 状态一定不是预期流程结果。                                     |

## 误报控制

- 规则只检查提取出的测试回调和有边界、静态可达的代码，不读取执行结果。
- 排除条件为字面量 false 的 `while` 循环体，以及 `for` 循环体和更新表达式。`for` 初始化和 `do...while` 首次循环体仍可达。
- 排除非空布尔、数字、BigInt 和字符串字面量后 `??` 的右侧，包含假值字面量。左侧为 `null` 时保留右侧，不求值未知表达式。
- 本地 Helper 的回调参数调用只有在静态可达时，才计入确定或不确定的回调执行证据；排除 `return`/`throw`/`break` 后（含 `switch` 的 `case`/`default` 子句内）及字面量 false 分支中的调用。
- Helper 回调参数在调用前存在可见写入时，原始回调是否执行保持不确定（WEAK）。调用后的写入和遮蔽作用域中的同名写入不使此前的执行证据失效。
- 参数写入检查同时适用于块状函数体、表达式体箭头 Helper 以及后续参数的默认初始化器，包括逗号表达式及解构赋值。
- `API001` 和 `E2E002` 要求有限断言是所有已识别断言的唯一目标。
- `E2E004` 只命中数值字面量；变量不命中。
- `UT004`、`API002`、`E2E003` 要求每个已识别断言都符合狭窄的存在性/可见性模式。`.not`、裸 expect 和混合断言会抑制提示；`.resolves`、`.rejects` 和可静态解开的 `expect.poll` 保留原 matcher 含义。
- Jest、Vitest 与 Node `node:test` 回调中的 Node 原生断言，要求存在从 `node:assert` 或 `node:assert/strict` 静态声明的 value binding；type-only import、未绑定名称、源码中可静态识别的遮蔽或重赋值，以及被直接替换的 namespace 方法不会被识别。比较断言和单参数 `assert()` / `assert.ok()` 会参与现有规则；不会追踪任意封装。
- matcher 识别接受从 `@jest/globals`、`vitest` 和 `@playwright/test` 导入的具名 `expect`，也支持通过 `@jest/globals`、`vitest` 或 `@playwright/test` 的字面量 CommonJS 解构取得别名。源码中可见的词法遮蔽或被重新赋值的 CommonJS 别名不会计入；文件级本地 `expect` 会抑制隐式全局 matcher 名称。
- matcher 链支持 `.not`、`.resolves` 和 `.rejects`。Vitest 与 Playwright 的 `expect.soft`、`expect.poll` 调用也会识别；只有表达式体或单一直接 `return` 的 polling 回调会被解开。若同文件 helper 返回 `expect.poll`，且所有静态可达调用点都链有 matcher，则不会将其视为裸 expect。取反的 API 请求回显/空结果和 E2E 空 UI 检查不会命中对应弱规则；取反、promise modifier 和非字面量 polling 结果不会触发字面量比较类 `FAKE` 规则。
- `UT002` 和 `UT003` 要求正向等值比较。`UT011` 同样要求正向等值比较，排除取反的 `node:assert` 方法及大小比较 matcher。`UT012` 报告直接丢弃的 expect factory。`UT013` 要求同一回调中直接出现零计数保护和框架 matcher。`UT008` 和 `E2E006` 要求会抛出异常的可达失败传播（排除不抛异常的 `expect.soft`），异步 matcher 须直接等待；`E2E006` 同样覆盖 Playwright 测试中吞掉普通 `expect` 断言的空 catch。
- `E2E008` 会识别直接表达式语句中的异步 Playwright matcher，以及被 `void` 明确丢弃的 matcher。已 `await` 的 matcher、同步 matcher，以及直接传入 `Promise.all` 的 matcher都不会触发该规则。
- 测试注册接受未被遮蔽的全局 `test`/`it` 名称，以及从受支持框架模块导入的别名和各框架支持的 `.skip`、`.only`、`.concurrent`、`.failing` / `.fails`、Playwright `.fail` / `.fixme`、`.each`、`.skipIf`、`.runIf` 形式。测试和 suite 的字面量名称按值保留，含插值的模板名称保留为源码文本；每个注册调用点仅提取一次，不求值循环表达式。回调参数可以引用同文件的函数声明或直接初始化为函数的变量；不会跟踪导入回调、任意别名、被遮蔽的绑定或存在静态写入的绑定，也不会通过本地 test wrapper 推断回调。
- 规则遍历会跳过未调用的嵌套函数；仅跟踪静态可达、同作用域且调用前没有可见绑定写入的本地 helper 链。只有当同文件 helper 直接调用对应的简单参数时，才会跟踪直接传入的 inline callback；条件调用仍视为不确定。Promise callback 仅在 primitive `Promise.resolve` / `Promise.reject` 链被测试回调返回或 await 时计入；当已知 settlement 使选中的 callback 不会执行、handler 被省略、返回基本字面量，或 `finally` handler 结果为空时，都会保留已知状态。另识别受支持 Vitest/Playwright `expect` binding 的 `expect.poll` callback、Playwright `expect(callback).toPass()` callback，以及直接 Array 字面量上能静态保证至少迭代一次的部分方法。`reduce` / `reduceRight` 必须能从字面量元素和可选初始值证明会迭代。断言若只位于任何不透明 callback 或条件调用的本地 helper callback 中，会将 UT001/E2E001 降为 WEAK；不会据此认定 callback 一定执行。直接作为对象字面量属性或方法传给不透明调用的函数，也按不透明 callback 处理。断言式名称的导入 helper 也只报告为 WEAK，因为其实现不在当前源码中检查。只有从 `fast-check` 导入的默认或 namespace binding，且调用形式为 `fc.assert(fc.property(..., callback))`，同时 `numRuns` 未提供或是静态正安全整数时，才会跟踪 property callback。Array `sort` / `toSorted`、任意方法和 helper 别名不会被假定为已执行。
- `PARSER001` 仅报告源码语法，不执行、解析依赖或验证运行时类型。
- 未命中的测试刻意保持为 `UNASSESSED`。
- v1.2 规则只使用有边界的源码形式；转换后的值、稳定 selector、重新抛出、已 await 调用、`Promise.all` 和混合有效断言是代表性不可触发样例。
- `ata benchmark` 比对版本化源码 fixture 以及精确的 rule/classification 身份；它是 fixture 一致性证据，不是运行时质量、覆盖率、mutation、precision、recall 或发布证据。

## 建议性策略边界

## CI 无关决策边界

## 仅 FAKE 门禁边界

显式 `ata gate` 是仅 FAKE 门禁：它要求 `mode: "gate"` 与 `blockOn: ["FAKE"]`。WEAK 永不阻断，通过门禁也不证明测试是 STRONG。

`ata decision` 仅将已校验的静态汇总事实投影为 version `1` 建议性决策。它拒绝 semantic/mutation 附件和未知字段；策略/基线 ID 仅为上下文。有效决策返回 `0`，但它不是 CI 门禁、豁免、发布决定，也不能证明未标记测试是 `STRONG`。

v0.9 的 GitHub Actions 参考工作流从 PR base SHA 或手动 `base-ref` 选择变更的受支持测试文件，仅将允许字段投影到 `ata decision`，并把静态审计结果写入 Job Summary。发现项是建议性结果，不会让该工作流失败；无效输入仍以退出码 `2` 失败。它不创建 PR 评论。

可选的 `--policy` 文件是这项纯源码审计的输入。它的 advisory `disabledRuleIds` 只影响策略展示以及禁用/活跃选择计数。它绝不移除发现项，也不改变规则分类、严重性、置信度、静态汇总、FTR、Trust Score 或退出码；策略不是 CI 门禁或发布决定。无效策略输入返回退出码 `2`。

## 新增规则

先写最小失败测试，确认它因缺少的行为而失败，再添加最小 AST 谓词。规则必须有稳定 namespace ID、信息/建议中的证据边界、正向与代表性反向测试；同次改动更新本目录与英文版本。
