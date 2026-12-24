<div align="right"><a href="../benchmark-coverage.md">English</a> · <strong>简体中文</strong></div>

# Benchmark 样例证据

[Version 2 Manifest](../../benchmarks/manifest.json) 列出源码路径、审计类型、精确的规则、分类、测试归属、可选证据偏移及显式不可触发项。[覆盖检查](../../tests/core/benchmark-coverage.test.ts)要求每种目录结果都有正向证据，每个规则 ID 都有不可触发证据。运行 Benchmark 时还会逐样例比较实际 Finding 与声明。

```bash
npm run benchmark
```

样例仅按源码读取，不会执行。Manifest 保留原有 12 个样例组。[回归语料](./regression-corpus.md)另增加 17 组。以下手写合成源码为 TASK-021 增加聚焦证据，预期结果均记录于 Manifest。

| 源码                                                                  | 预期 Finding        | 用途                             |
| --------------------------------------------------------------------- | ------------------- | -------------------------------- |
| [Unit 缺少断言](../../benchmarks/v1/unit-absence.test.ts)             | UT001 / FAKE        | 只有操作，没有可识别断言         |
| [Unit 不透明回调](../../benchmarks/v1/unit-opaque.test.ts)            | UT001 / WEAK        | 断言执行状态不确定               |
| [Unit 自身比较](../../benchmarks/v1/unit-identity.test.ts)            | UT003 / FAKE        | 比较相同表达式                   |
| [Unit 真值](../../benchmarks/v1/unit-truthy.test.ts)                  | UT004 / WEAK        | 仅检查真值                       |
| [Unit Catch](../../benchmarks/v1/unit-catch.test.ts)                  | UT008 / FAKE        | 捕获直接断言失败                 |
| [Unit 不确定 Catch](../../benchmarks/v1/unit-uncertain-catch.test.ts) | UT008 / WEAK        | 被捕获操作的失败证据不确定       |
| [API 状态](../../benchmarks/v1/api-status.test.ts)                    | API001 / WEAK       | 仅检查响应状态                   |
| [E2E 缺少断言](../../benchmarks/v1/e2e-absence.e2e.ts)                | E2E001 / FAKE       | 导航后没有可识别断言             |
| [E2E 不透明回调](../../benchmarks/v1/e2e-opaque.e2e.ts)               | E2E001 / WEAK       | 断言执行状态不确定               |
| [E2E URL](../../benchmarks/v1/e2e-url.e2e.ts)                         | E2E002 / WEAK       | 仅检查 URL                       |
| [E2E 可见性](../../benchmarks/v1/e2e-visible.e2e.ts)                  | E2E003 / WEAK       | 仅检查可见性                     |
| [E2E 等待](../../benchmarks/v1/e2e-wait.e2e.ts)                       | E2E004 / WEAK       | 字面量等待，操作和断言均已 await |
| [E2E Catch](../../benchmarks/v1/e2e-catch.e2e.ts)                     | E2E006 / FAKE       | 捕获已等待断言的失败             |
| [Parser 错误](../../benchmarks/v1/parser-invalid.fixture.ts)          | PARSER001 / INVALID | 语法有意无效                     |

E2E 样例为已等待的调用显式声明 E2E008 和 E2E009 不可触发。有效源码样例声明 PARSER001 不可触发。Parser 错误样例必须保留无效语法，因此已从格式检查中排除。

这些数据只证明样例契约符合性。它们不衡量运行时行为、测试质量、覆盖率、变异得分、精确率或召回率。TASK-022 已迁移至 v2，非 Parser Finding 校验测试归属。详见[归属契约](./benchmark-ownership.md)。
