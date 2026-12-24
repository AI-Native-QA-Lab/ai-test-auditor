<div align="right"><a href="../regression-corpus.md">English</a> · <strong>简体中文</strong></div>

# 回归语料

[Benchmark Manifest](../../benchmarks/manifest.json) 包含 17 个纯源码回归样例。每例声明精确预期 Finding 与显式排除项。[来源记录](../../benchmarks/regression/provenance.json)列出关联的独立测试、类别和原因。样例根据回归场景手写生成。关联测试提供分析行为的证据。所有样例均不会被导入或执行。

| 源码                                                                                                   | 预期 Finding     | 用途                                             |
| ------------------------------------------------------------------------------------------------------ | ---------------- | ------------------------------------------------ |
| [jest-parameterized](../../benchmarks/regression/jest-parameterized.test.ts)                           | UT003 / FAKE     | Jest 参数化注册与结构相等                        |
| [vitest-conditional-registration](../../benchmarks/regression/vitest-conditional-registration.test.ts) | 无               | 条件注册包含有意义的断言                         |
| [node-native-identity](../../benchmarks/regression/node-native-identity.test.ts)                       | UT003 / FAKE     | Node 原生断言绑定与相同表达式                    |
| [node-anonymous-literal](../../benchmarks/regression/node-anonymous-literal.test.ts)                   | UT002 / FAKE     | 匿名 Node 回调中的原生断言                       |
| [api-fixture-catch](../../benchmarks/regression/api-fixture-catch.test.ts)                             | API010 / FAKE    | 已等待的 Playwright 请求被空 Catch 捕获          |
| [api-ordinary-object](../../benchmarks/regression/api-ordinary-object.test.ts)                         | 无               | 名为 request 的普通对象不是受支持 API 客户端     |
| [page-object](../../benchmarks/regression/page-object.e2e.ts)                                          | 无               | 页面对象配合可观察断言和稳定的角色定位器         |
| [locator-alias](../../benchmarks/regression/locator-alias.e2e.ts)                                      | E2E005 / WEAK    | Page 派生的定位器别名保留选择器证据              |
| [local-helper](../../benchmarks/regression/local-helper.test.ts)                                       | UT003 / FAKE     | 被调用的同作用域 Helper 提供断言证据             |
| [imported-helper](../../benchmarks/regression/imported-helper.test.ts)                                 | UT001 / WEAK     | 导入的断言式 Helper 行为保持不确定               |
| [conditional-assertion](../../benchmarks/regression/conditional-assertion.e2e.ts)                      | E2E007 / WEAK    | 区分条件断言与无条件 Playwright 断言             |
| [awaited-promise](../../benchmarks/regression/awaited-promise.test.ts)                                 | UT003 / FAKE     | 已等待的已解析 Promise 回调提供断言证据          |
| [fixture-request](../../benchmarks/regression/fixture-request.e2e.ts)                                  | 无               | 等待 Fixture 并使用稳定定位器验证可观察结果      |
| [unreachable-catch](../../benchmarks/regression/unreachable-catch.test.ts)                             | UT008 / WEAK     | 不可达断言无法证明失败被吞                       |
| [unawaited-promise-catch](../../benchmarks/regression/unawaited-promise-catch.test.ts)                 | UT008 / WEAK     | 未等待的异步 Matcher 无法证明同步 Catch 捕获失败 |
| [shared-assertion](../../benchmarks/regression/shared-assertion.test.ts)                               | 无               | 两个测试调用共享断言 Helper。                    |
| [shared-fake-assertion](../../benchmarks/regression/shared-fake-assertion.test.ts)                     | UT002 / FAKE × 2 | 两个测试分别关联同一 Helper 证据                 |

运行 `npm run benchmark` 可验证完整 Manifest。[语料测试](../../tests/core/regression-corpus.test.ts)校验用例列表、来源引用、排除项和基准结果。语料仅验证静态契约符合性。
