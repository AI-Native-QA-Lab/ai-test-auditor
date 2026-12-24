<div align="right"><a href="../rule-applicability.md">English</a> · <strong>简体中文</strong></div>

# 规则适用范围复核

TASK-011 复核当前执行规则，TASK-019 在下文记录自动领域决策。此次复核保持默认值、规则 ID 和公开结果不变。修改共享执行逻辑或默认值须先批准设计。

## 当前路由

`--type auto` 使用提取出的类型。文件框架为 Playwright 时，当前提取结果默认使用 `e2e`，其他文件通常保持 `unknown`。显式指定 `unit`、`api` 或 `e2e` 会覆盖提取类型。框架不是 Playwright 时，Unit 规则也处理 `unknown`。API 和 E2E 规则要求各自的类型。Parser 诊断独立于类型，适用于每个选中的文件。

框架识别和源码证据分别检查。Jest、Vitest 和 Node 测试可使用静态绑定的 Node 断言。Playwright fixture 证据要求对应的 Playwright 注册。当前文件框架来自首个受支持的运行时导入，混合框架文件可能受影响。

## 规则目录矩阵

| 规则      | 当前领域 | 所需源码证据                                                |
| --------- | -------- | ----------------------------------------------------------- |
| UT001     | Unit     | 无可识别断言，不透明或导入 helper 证据降为 WEAK             |
| UT002     | Unit     | 相同基本字面量的正向等值比较                                |
| UT003     | Unit     | 结构相同表达式的正向等值比较，可能产生不同值的求值降为 WEAK |
| UT004     | Unit     | 仅存在性或真值断言                                          |
| UT008     | Unit     | 空或仅日志的 catch，FAKE 要求断言失败可传至该处             |
| UT011     | Unit     | 相同调用方和结构相同的参数重复调用                          |
| UT012     | Unit     | 直接丢弃的 expect factory                                   |
| UT013     | Unit     | 同一回调中直接出现零计数保护和框架 matcher                  |
| UT014     | Unit     | 仅 mock 交互断言                                            |
| UT015     | Unit     | 仅快照断言                                                  |
| API001    | API      | 仅响应状态断言                                              |
| API002    | API      | 仅响应 body 存在性                                          |
| API003    | API      | 仅响应对象存在性                                            |
| API004    | API      | 直接回显请求载荷                                            |
| API005    | API      | 仅响应属性存在性                                            |
| API006    | API      | 仅响应 headers                                              |
| API007    | API      | 仅 content type 元数据                                      |
| API008    | API      | 仅请求方法或 URL 元数据                                     |
| API009    | API      | 仅空响应结果                                                |
| API010    | API      | 可达且已 await 的受支持请求及吞错 catch                     |
| E2E001    | E2E      | 无可识别断言，不透明或导入 helper 证据降为 WEAK             |
| E2E002    | E2E      | 仅 URL 断言                                                 |
| E2E003    | E2E      | 仅可见性断言                                                |
| E2E004    | E2E      | 字面量固定页面等待                                          |
| E2E005    | E2E      | 结构不稳定的 selector 字面量                                |
| E2E006    | E2E      | 空或仅日志的 catch，FAKE 要求断言失败可传至该处             |
| E2E007    | E2E      | 条件断言                                                    |
| E2E008    | E2E      | 直接丢弃的异步 Playwright matcher                           |
| E2E009    | E2E      | 直接丢弃或未读取的页面操作                                  |
| E2E010    | E2E      | 仅空文本或属性断言                                          |
| PARSER001 | 所有文件 | 源码解析诊断                                                |

## 示例与建议

- 仅调用 `run()` 的 Vitest 回调在 auto 下为 `unknown`，可能报告 UT001。指定 `--type api` 后不运行 UT001，当前 API 目录没有通用无断言规则。
- 仅调用 `page.goto('/')` 的 Playwright 回调默认报告 E2E001。指定 `--type api` 后不运行 E2E001，指定 `--type unit` 后运行 Unit 规则。
- API 响应状态断言在 API 模式报告 API001。强制 Unit 模式会使用 Unit 谓词。单一类型避免跨领域重复，同领域内多条规则仍可能报告同一源码。
- 每种类型覆盖下仍会输出文件级 Parser 诊断。

<a name="automatic-domain-decision"></a>

## 自动领域决策

TASK-019 延期自动 API 推断。保留现有默认行为和显式 `--type` 优先级。响应形状或名为 `request` 的变量不足以确定领域。Playwright 请求 Fixture 也可能出现在浏览器流程中。混合文件仍受首个框架的文件级判断限制。

[领域路由回归](../../tests/core/domain-routing.test.ts)记录了以下实际结果。

| 源码                                    | 当前 auto               | 显式覆盖                              | 未来 API 推断的影响                                       |
| --------------------------------------- | ----------------------- | ------------------------------------- | --------------------------------------------------------- |
| Vitest 响应状态断言                     | `unknown`，无 Finding   | `api` 产生 API001 / WEAK              | 可能为原先未标记的测试增加 API001。单凭状态无法确定领域。 |
| Playwright 导航且无断言                 | `e2e`，E2E001 / FAKE    | `api` 无 Finding                      | 改变领域可能移除阻断 Finding。                            |
| 已等待的 Playwright 请求被空 Catch 捕获 | 按当前文件框架为 `e2e`  | `api` 产生 API010 / FAKE              | 请求 Fixture 证明客户端来源，流程仍可能属于 E2E。         |
| 名为 `request` 的本地对象               | Vitest 文件为 `unknown` | `api` 不产生 API010                   | 按名称推断会误判普通对象。                                |
| 混合 Vitest 和 Playwright 导入          | 两个注册均使用首个框架  | 显式类型选择规则族，Parser 诊断仍保留 | 按注册识别框架会改变现有 Finding。                        |

未来方案应将不确定的 API 意图保留为 Unknown，并保持显式覆盖。变更默认值前需记录正反样例、变更前后的 Finding 与门禁数量、混合文件处理和迁移计划。获批变更须建立独立实施任务及回归标准。
