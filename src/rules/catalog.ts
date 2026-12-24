import type { Classification, Confidence, Severity } from '../core/types.js';

export type RuleType = 'unit' | 'api' | 'e2e' | 'parser';

export interface RuleOutcome {
  readonly classification: Classification;
  readonly severity: Severity;
  readonly confidence: Confidence;
}

export interface RuleDefinition {
  readonly id: string;
  readonly type: RuleType;
  readonly classification: Classification;
  readonly severity: Severity;
  readonly confidence: Confidence;
  readonly outcomes: readonly RuleOutcome[];
  readonly description: {
    readonly en: string;
    readonly zh: string;
  };
  readonly evidenceBoundary: {
    readonly en: string;
    readonly zh: string;
  };
}

const weakHigh: RuleOutcome = {
  classification: 'WEAK',
  severity: 'WARNING',
  confidence: 'HIGH',
};
const weakMedium: RuleOutcome = {
  classification: 'WEAK',
  severity: 'WARNING',
  confidence: 'MEDIUM',
};

function rule(
  id: string,
  type: RuleType,
  classification: Classification,
  severity: Severity,
  description: string,
  descriptionZh: string,
  evidenceBoundary: string,
  evidenceBoundaryZh: string,
  options: {
    readonly confidence?: Confidence;
    readonly additionalOutcomes?: readonly RuleOutcome[];
  } = {},
): RuleDefinition {
  const confidence = options.confidence ?? 'HIGH';
  return {
    id,
    type,
    classification,
    severity,
    confidence,
    outcomes: [
      { classification, severity, confidence },
      ...(options.additionalOutcomes ?? []),
    ],
    description: { en: description, zh: descriptionZh },
    evidenceBoundary: { en: evidenceBoundary, zh: evidenceBoundaryZh },
  };
}

export const RULE_CATALOG: readonly RuleDefinition[] = [
  rule(
    'UT001',
    'unit',
    'FAKE',
    'CRITICAL',
    'Unit callback has no recognized expect or bound Node assert call with established execution; assertions found only in opaque callbacks or imported assertion-like helpers are reported as WEAK.',
    'Unit 回调中没有能确认执行的 expect 或已绑定的 Node assert 调用；只在不透明 callback 或断言式导入 helper 中发现的断言会报告为 WEAK。',
    'An assertion-free callback may still have value through another mechanism; callback execution and imported helper behavior can remain uncertain.',
    '没有断言的回调可能通过其他机制产生价值；callback 执行状态和导入 helper 行为可能仍不确定。',
    { additionalOutcomes: [weakMedium] },
  ),
  rule(
    'UT002',
    'unit',
    'FAKE',
    'CRITICAL',
    'A positive equality matcher or Node equality assertion compares identical primitive literals.',
    '正向等值 matcher 或 Node 等值断言比较相同基本字面量。',
    'Negation, promise modifiers and non-equality comparisons are excluded.',
    '排除取反、Promise 修饰符和非等值比较。',
  ),
  rule(
    'UT003',
    'unit',
    'FAKE',
    'CRITICAL',
    'A positive equality matcher or Node equality assertion compares expressions with identical structural text.',
    '正向等值 matcher 或 Node 等值断言比较结构完全相同的表达式。',
    'Semantically equivalent but differently written expressions are not inferred.',
    '不会推断写法不同但语义等价的表达式。',
    { additionalOutcomes: [weakHigh] },
  ),
  rule(
    'UT004',
    'unit',
    'WEAK',
    'WARNING',
    'Every direct assertion only checks zero-argument existence or truthiness.',
    '所有直接断言只检查无参数的存在性或真值。',
    'Existence or truthiness may be the intended unit contract.',
    '存在性或真值可能就是预期的单元契约。',
  ),
  rule(
    'UT008',
    'unit',
    'FAKE',
    'CRITICAL',
    'An empty or console-only catch is FAKE when a reachable assertion failure can reach it.',
    '空 catch 或仅日志的 catch 在可达断言失败能传至该 catch 时为 FAKE。',
    'Unawaited asynchronous assertions, intervening catches and overriding finally blocks do not establish a swallowed assertion.',
    '未等待的异步断言、中间 catch 和覆盖控制流的 finally 无法证明断言失败被吞。',
    { additionalOutcomes: [weakMedium] },
  ),
  rule(
    'UT011',
    'unit',
    'WEAK',
    'WARNING',
    'Matcher or Node native comparison assertion calls the same callee with structurally identical arguments on both sides.',
    'matcher 或 Node 原生比较断言两侧调用相同 callee 且参数结构相同。',
    'The rule does not judge two-call comparisons with different arguments.',
    '不会判断参数不同的双调用比较。',
    { confidence: 'MEDIUM' },
  ),
  rule(
    'UT012',
    'unit',
    'FAKE',
    'CRITICAL',
    'A callback directly discards an expect call without a matcher.',
    '回调直接丢弃没有 matcher 的 expect 调用。',
    'Returned, assigned or passed factories can be used elsewhere and are not treated as discarded.',
    '返回、赋值或传递的 factory 可能在其他位置使用，不视为已丢弃。',
  ),
  rule(
    'UT013',
    'unit',
    'FAKE',
    'CRITICAL',
    'An unconditional expect.assertions(0) and framework matcher occur directly in the same callback.',
    '无条件 expect.assertions(0) 与框架 matcher 直接出现在同一回调中。',
    'Conditional matchers and Node native assertions do not establish a framework count contradiction.',
    '条件 matcher 和 Node 原生断言不能证明框架计数矛盾。',
  ),
  rule(
    'UT014',
    'unit',
    'WEAK',
    'WARNING',
    'Every direct assertion only verifies mock interaction.',
    '所有直接断言只验证 mock 交互。',
    'Interaction assertions may be valid; business sufficiency is not inferred.',
    '交互断言可能有效，不推断其业务充分性。',
  ),
  rule(
    'UT015',
    'unit',
    'WEAK',
    'WARNING',
    'Every direct assertion only uses a snapshot matcher.',
    '所有直接断言只使用 snapshot matcher。',
    'Snapshots may be valid regression contracts.',
    'snapshot 可能是有效的回归契约。',
  ),
  rule(
    'API001',
    'api',
    'WEAK',
    'WARNING',
    'Every recognized assertion only checks response status.',
    '所有可识别断言只检查 response 状态。',
    'Status-only may be sufficient for a specific endpoint.',
    '仅状态码对特定 endpoint 可能足够。',
  ),
  rule(
    'API002',
    'api',
    'WEAK',
    'WARNING',
    'Every direct assertion only checks response body or data existence.',
    '所有直接断言只检查 response body 或 data 存在。',
    'Body/data existence may be an intentional minimum contract.',
    'body/data 存在可能是有意设计的最低契约。',
  ),
  rule(
    'API003',
    'api',
    'WEAK',
    'WARNING',
    'Every direct assertion only checks that the response object exists.',
    '所有直接断言只检查 response 对象存在。',
    'Schema and business state are not inferred.',
    '不会推断 schema 或业务状态。',
  ),
  rule(
    'API004',
    'api',
    'WEAK',
    'WARNING',
    'Every response body or data assertion directly echoes a request-like value.',
    '所有响应 body 或 data 断言都直接回显 request-like 值。',
    'Only declared request-like names and properties are recognized.',
    '仅识别明确声明的 request-like 名称和属性。',
  ),
  rule(
    'API005',
    'api',
    'WEAK',
    'WARNING',
    'Every body or data assertion only checks property presence.',
    '所有 body 或 data 断言只检查属性存在。',
    'Property presence may be a valid minimum schema check.',
    '属性存在可能是有效的最低 schema 检查。',
  ),
  rule(
    'API006',
    'api',
    'WEAK',
    'WARNING',
    'Every assertion only checks response headers existence.',
    '所有断言只检查 response headers 存在。',
    'Header existence is not treated as endpoint correctness.',
    '不会把 header 存在解释为 endpoint 正确。',
  ),
  rule(
    'API007',
    'api',
    'WEAK',
    'WARNING',
    'Every assertion only checks response content-type or metadata.',
    '所有断言只检查 response content-type 或元数据。',
    'Metadata does not prove body or business state.',
    '元数据不证明 body 或业务状态。',
  ),
  rule(
    'API008',
    'api',
    'WEAK',
    'WARNING',
    'Every assertion only checks response request method or URL metadata.',
    '所有断言只检查 response request 的 method 或 URL 元数据。',
    'Transport checks are not interpreted as business verification.',
    '不会把 transport 检查解释为业务验证。',
  ),
  rule(
    'API009',
    'api',
    'WEAK',
    'WARNING',
    'Every body or data assertion only checks an empty or zero-length result.',
    '所有 body 或 data 断言只检查空结果或零长度。',
    'An empty result may be a valid business outcome.',
    '空结果可能是合法业务结果。',
  ),
  rule(
    'API010',
    'api',
    'FAKE',
    'CRITICAL',
    'An awaited request from a Playwright request fixture or imported axios client is caught by an empty or console-only catch.',
    '来自 Playwright request fixture 或导入 axios 客户端的已 await 请求被空 catch 或 console-only catch 捕获。',
    'Unbound, shadowed or visibly replaced clients and methods, unreachable or unawaited requests, and overriding finally blocks are excluded. The expectedness of the failure remains unknown.',
    '排除未绑定、被遮蔽或显式改写的客户端及方法、不可达或未 await 的请求，以及覆盖控制流的 finally。无法确定该错误是否符合预期。',
  ),
  rule(
    'E2E001',
    'e2e',
    'FAKE',
    'CRITICAL',
    'Playwright journey has no recognized expect assertion with established execution; assertions found only in opaque callbacks or imported assertion-like helpers are reported as WEAK.',
    'Playwright 流程中没有能确认执行的 expect 断言；只在不透明 callback 或断言式导入 helper 中发现的断言会报告为 WEAK。',
    'Action-only journeys may still be setup or exploration; callback execution and imported helper behavior can remain uncertain.',
    '只有操作的流程可能仍用于准备或探索。',
    { additionalOutcomes: [weakMedium] },
  ),
  rule(
    'E2E002',
    'e2e',
    'WEAK',
    'WARNING',
    'Every recognized Playwright assertion checks only the page URL.',
    '所有可识别的 Playwright 断言只检查页面 URL。',
    'URL-only may be sufficient for a specific journey.',
    '仅 URL 对特定流程可能足够。',
  ),
  rule(
    'E2E003',
    'e2e',
    'WEAK',
    'WARNING',
    'Every direct Playwright assertion only checks element visibility.',
    '所有直接 Playwright 断言只检查元素可见性。',
    'Visibility may be the intended journey outcome.',
    '可见性可能就是预期的流程结果。',
  ),
  rule(
    'E2E004',
    'e2e',
    'WEAK',
    'WARNING',
    'page.waitForTimeout receives a numeric literal.',
    'page.waitForTimeout 使用了数字字面量。',
    'Variables and external-system requirements are not inferred.',
    '不会推断变量等待或外部系统要求。',
  ),
  rule(
    'E2E005',
    'e2e',
    'WEAK',
    'WARNING',
    'Selector literal relies on an unstable CSS, tag, ID, XPath, or structure form.',
    'selector 字面量依赖不稳定的 CSS、tag、ID、XPath 或结构形式。',
    'Stable role, label, and test-id selectors are outside the rule.',
    '稳定的 role、label 和 test-id selector 不属于此规则。',
  ),
  rule(
    'E2E006',
    'e2e',
    'FAKE',
    'CRITICAL',
    'An empty or console-only catch is FAKE when a reachable assertion failure can reach it, including awaited asynchronous matchers.',
    '空 catch 或 console-only catch 在可达断言失败能传至该处时为 FAKE，包括已等待的异步 matcher。',
    'Uncertain propagation, intervening catches and overriding finally blocks remain WEAK.',
    '传播不确定、中间 catch 和覆盖控制流的 finally 保持为 WEAK。',
    { additionalOutcomes: [weakMedium] },
  ),
  rule(
    'E2E007',
    'e2e',
    'WEAK',
    'WARNING',
    'Expect assertion is located inside a conditional branch.',
    'expect 断言位于条件分支中。',
    'The condition may be valid; only path coverage is questioned.',
    '条件可能合理；该规则只提示路径覆盖问题。',
  ),
  rule(
    'E2E008',
    'e2e',
    'FAKE',
    'CRITICAL',
    'Direct Playwright matcher expression is not awaited.',
    '直接 Playwright matcher 表达式没有 await。',
    'Promise.all and custom wrappers are outside this direct-call rule.',
    'Promise.all 和自定义封装不属于此直接调用规则。',
  ),
  rule(
    'E2E009',
    'e2e',
    'WEAK',
    'WARNING',
    'Explicit Playwright page action is not awaited.',
    '明确的 Playwright page action 没有 await。',
    'Only the declared page action method list is recognized.',
    '仅识别声明过的 page action 方法列表。',
  ),
  rule(
    'E2E010',
    'e2e',
    'WEAK',
    'WARNING',
    'Every direct assertion only checks empty text or an empty attribute.',
    '所有直接断言只检查空文本或空属性。',
    'An empty state may be a valid journey outcome.',
    '空状态可能是合法流程结果。',
  ),
  rule(
    'PARSER001',
    'parser',
    'INVALID',
    'WARNING',
    'TypeScript reports a parser diagnostic for a selected test file.',
    'TypeScript 为选中的测试文件报告 parser 诊断。',
    'Parser syntax evidence is not runtime validity evidence.',
    '源码语法证据不等于运行时有效性证据。',
  ),
] as const;

export function getRuleDefinition(ruleId: string): RuleDefinition | undefined {
  return RULE_CATALOG.find((definition) => definition.id === ruleId);
}

export function isRuleOutcome(ruleId: string, outcome: RuleOutcome): boolean {
  return (
    getRuleDefinition(ruleId)?.outcomes.some(
      (allowed) =>
        allowed.classification === outcome.classification &&
        allowed.severity === outcome.severity &&
        allowed.confidence === outcome.confidence,
    ) ?? false
  );
}

export function supportedRuleIds(): readonly string[] {
  return RULE_CATALOG.map((definition) => definition.id);
}
