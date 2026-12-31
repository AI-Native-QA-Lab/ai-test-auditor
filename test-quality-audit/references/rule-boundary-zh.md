# 规则边界

GitHub Actions 参考工作流使用 `base-ref` 选择变更源码，并可展示建议性结果；它不会创建 PR 评论或执行证据。

此 Skill 与当前 CLI 范围保持一致。仅在源码中出现已记录的语法条件时，才引用 31 个目录 ID：UT001–UT004、UT008、UT011–UT015、API001–API010、E2E001–E2E010 和 PARSER001。触发条件与排除项见仓库[规则目录](../../docs/zh/rules.md)。

v1.2 新增内容仍限于源码分析：请求回显、仅有元数据的 API 检查、空结果、不稳定 selector、被吞掉的 Playwright 错误、条件断言、未 await 的 matcher、未 await 的页面操作（包括赋给没有读取引用的局部变量的操作 Promise）和空 UI 值都不能作为运行时结论。UT003 中新建数组、对象、函数、class、RegExp 或 JSX 身份属于上下文相关情况，只能标为 `WEAK`。`ata benchmark` 比较版本化 fixture 的 `expectedFindings` 和 `nonTriggers`；benchmark 一致性不是执行证据。

API010 要求关联的 try 块中存在可达且已 await 的受支持请求。接收者必须是 Playwright request fixture 或静态绑定的 axios client，catch 必须为空或仅调用 console。排除被遮蔽的接收者、被改写的方法、覆盖控制流的 finally，以及未 await 或被 return 的 Promise。

UT002 和 UT003 要求正向相等比较。UT012 报告被直接丢弃的 expect 工厂调用；UT013 要求零计数 guard 和框架 matcher 出现在同一回调中。条件 matcher 与 Node 原生断言不能证明计数矛盾。

对 UT001/E2E001，位于不透明回调或条件调用的本地 helper 回调中的断言，以及对导入的断言式 helper 的调用，都属于不确定证据，应标为 `WEAK`，不能标为 `FAKE`。直接作为对象字面量属性或方法传给不透明调用的函数也属于不透明回调。不会检查导入 helper 的实现。传给同文件 helper 的回调，仅当 helper 直接调用与之匹配的简单参数时才跟踪。来自 `node:assert` 和 `node:assert/strict` 的 Node `assert` 绑定在 Jest、Vitest 和 Node `node:test` 回调中计为断言。UT008 仅当可达断言失败能够到达关联 catch 时才是 `FAKE`。异步 matcher 必须直接 await。中间 catch 和 finally 中可见的异常控制流保持为 `WEAK`，因为错误可能是预期行为或以不同方式继续传播。CLI 仅在静态运行次数为正时跟踪导入的 fast-check 默认/namespace 绑定所构成的 `fc.assert(fc.property(..., callback))`。外层 suite 中声明的同文件 helper 只有被当前测试直接调用时才计入；兄弟测试回调保持隔离。

| 分类         | 仅在以下条件成立时使用                                                                            |
| ------------ | ------------------------------------------------------------------------------------------------- |
| `FAKE`       | 源码中出现已记录且确定性的虚假信心语法模式。                                                      |
| `WEAK`       | 源码中出现已记录的有限断言、固定等待或可能产生副作用的重复求值模式，例如重复调用或属性/元素读取。 |
| 审查问题     | 需要更多应用上下文、预期行为或运行时证据。                                                        |
| `UNASSESSED` | 没有明确命中已记录的确定性规则。                                                                  |

除非另有 Parser 或执行证据，不要因 import、fixture、依赖、语法或运行时失败报告 `INVALID`。当前 CLI 不会生成这些证据。

可选 version `1` policy（`id`、`mode: "advisory"` 和可选的唯一 `disabledRuleIds`）是纯源码审计的输入，只展示禁用/活跃选择计数；它不会执行测试、模型或 mutation 命令，不会移除 finding、改变静态分类或退出语义，也不会成为 CI gate 或作发布决定。

可选 version `1` baseline 记录唯一 finding 身份（`ruleId`、根相对 POSIX `filePath`、`line`、`classification` 和 `severity`）。历史/新增计数仅供身份提示；历史 finding 不会被接受或豁免，也不能改变 finding、分类、分数、policy 计数或退出语义。

显式 gate policy 使用 `mode: "gate"` 和 `blockOn: ["FAKE"]`。仅 FAKE gate 读取严格静态快照，不执行源码，也不会因 WEAK 阻断。
