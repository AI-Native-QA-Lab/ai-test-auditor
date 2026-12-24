<div align="right"><a href="../fake-rule-review.md">English</a> · <strong>简体中文</strong></div>

# FAKE 规则复核

TASK-010 逐项复核 `FAKE` 输出的源码证据。[规则目录](./rules.md)定义公开边界。[边界测试](../../tests/core/fake-boundaries.test.ts)、[请求测试](../../tests/core/api010.test.ts)和[规则测试](../../tests/core/rule-engine.test.ts)只分析源码片段，不执行片段。

| 规则   | 决策与代表性反例                                                                                                                                |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| UT001  | 回调没有可识别断言时报告。跟踪支持的本地调用与回调。不透明回调和断言式导入 helper 保持 WEAK。分析器无法识别所有自定义断言。                     |
| UT002  | 要求正向等值比较和相同基本字面量。排除取反、Promise 修饰和非等值比较。必然失败的负向断言不属于恒真比较。                                        |
| UT003  | 要求正向等值比较和相同结构文本。调用、属性读取、新身份等可能产生不同值的求值保持 WEAK。                                                         |
| UT008  | 要求可达的同步断言或直接等待的异步断言，且失败可传至 catch。中间 catch、finally 中可见的跳转和未等待的 Promise 保持 WEAK。                      |
| UT012  | 报告直接丢弃的 expect factory，包括显式 void。赋值、传递和返回的 factory 可能在别处使用。返回的本地 poll factory 按已知调用点检查。             |
| UT013  | 要求直接的零计数保护和同一回调中的直接框架 matcher。条件 matcher 和 Node 原生断言无法证明矛盾。                                                 |
| API010 | 要求 Playwright 注册 fixture 或导入 axios 客户端的可达已 await 请求。排除遮蔽、可见的方法改写、未等待请求、重新抛出和可能覆盖控制流的 finally。 |
| E2E001 | 流程没有可识别断言时报告。不透明回调和断言式导入 helper 保持 WEAK。支持范围以外的自定义行为仍不确定。                                           |
| E2E006 | 要求断言失败可传至空 catch 或仅日志的 catch。异步 matcher 必须直接等待。传播不确定时保持 WEAK。                                                 |
| E2E008 | 报告直接丢弃的异步 Playwright matcher，包括 void。排除已等待、返回、封装和同步 matcher。不会分析任意 Promise 消费方。                           |

分析会跳过布尔字面量确定无法执行的分支，以及直接 return、throw、break 或 continue 后的语句。其他分支是否执行无法证明。未命中的测试仍为 UNASSESSED。[目录输出测试](../../tests/core/catalog-outputs.test.ts)对照实际输出与全部声明组合，包含 Parser 诊断。
