import type { AuditResult, Finding, IdentifiedTestCase } from './core/types.js';
import type { ReportLocale } from './reporters.js';

export type ReportSources = ReadonlyMap<string, string>;

type FindingCopy = (
  finding: Finding,
  locale: ReportLocale,
) => {
  readonly message: string;
  readonly remediation: string;
};

const copy = {
  en: {
    notice: 'Static source analysis only. Unflagged tests remain UNASSESSED.',
    counts: 'Audit items',
    callbacks: 'Extracted callbacks',
    scope: 'Extraction scope',
    scores: 'Scores',
    ftr: 'Fake Test Ratio',
    trust: 'Trust Score',
    ftrNote: 'FAKE / assessed items, including parser diagnostics.',
    noAssessed: 'No assessed items, so the ratio is 0.',
    trustNote:
      '100 minus 25 per critical and 10 per warning finding, bounded at zero.',
    navigation: 'Browse findings',
    filter: 'Filter findings',
    classification: 'Classification',
    all: 'All classifications',
    reset: 'Reset filters',
    owner: 'Owning test',
    evidence: 'Evidence',
    source: 'Source location',
    remediation: 'Remediation',
    noResults: 'No findings match these filters.',
    noFindings: 'No findings were reported by static analysis.',
    scopeUnavailable: 'Extraction scope is unavailable.',
    scopeCounts: (s: NonNullable<AuditResult['scope']>) =>
      `${s.discoveredFiles} files found · ${s.selectedFiles} selected · ${s.filteredFiles} filtered · ${s.parseAttempts} parsed · ${s.extractedCallbacks} callbacks extracted · ${s.parserDiagnostics} parser diagnostics`,
    registrations: (s: NonNullable<AuditResult['scope']>) =>
      `${s.candidateRegistrations} candidate registrations · ${s.unsupportedRegistrations} unsupported. Runner instances were not counted.`,
  },
  'zh-CN': {
    notice: '仅静态源码分析。未命中的测试仍为 UNASSESSED。',
    counts: '审计项',
    callbacks: '已提取回调',
    scope: '提取范围',
    scores: '分数',
    ftr: '虚假测试比例',
    trust: '信任分数',
    ftrNote: 'FAKE / 已评估项，包含解析诊断。',
    noAssessed: '无已评估项，比例为 0。',
    trustNote: '从 100 按每条严重发现扣 25、警告发现扣 10，最低为 0。',
    navigation: '浏览发现项',
    filter: '筛选发现项',
    classification: '分类',
    all: '全部分类',
    reset: '重置筛选',
    owner: '所属测试',
    evidence: '证据',
    source: '源码位置',
    remediation: '修复建议',
    noResults: '没有匹配当前筛选条件的发现项。',
    noFindings: '静态分析未发现问题。',
    scopeUnavailable: '提取范围不可用。',
    scopeCounts: (s: NonNullable<AuditResult['scope']>) =>
      `发现 ${s.discoveredFiles} 个文件 · 选中 ${s.selectedFiles} 个 · 筛除 ${s.filteredFiles} 个 · 解析 ${s.parseAttempts} 个 · 提取 ${s.extractedCallbacks} 个回调 · ${s.parserDiagnostics} 条解析诊断`,
    registrations: (s: NonNullable<AuditResult['scope']>) =>
      `候选注册 ${s.candidateRegistrations} 个 · 未支持 ${s.unsupportedRegistrations} 个。未统计运行器实例。`,
  },
} as const;

const styles = `
:root{color-scheme:dark;--bg:#111827;--panel:#1f2937;--ink:#f3f4f6;--muted:#cbd5e1;--border:#475569;--link:#93c5fd;--fake:#fb7185;--weak:#fbbf24}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px ui-sans-serif,system-ui,sans-serif}
main{max-width:1480px;margin:auto;padding:32px}h1{font-family:Charter,Georgia,serif;letter-spacing:-.02em;margin:24px 0}
h2{font-size:1.1rem;margin:0 0 8px}p{margin:0 0 10px}.layout{display:grid;grid-template-columns:280px minmax(0,1fr);gap:24px;align-items:start}
.content>h2{font-size:1.5rem;margin:0 0 .83em}nav h2{font-size:1rem}
.panel,.card,.finding,fieldset{background:var(--panel);padding:16px;border:1px solid var(--border);border-radius:8px;min-width:0}
nav{position:sticky;top:16px;max-height:calc(100vh - 32px);overflow:auto}nav button{display:block;text-align:left;width:100%;margin:5px 0}
button,select{font:inherit;padding:8px;background:var(--bg);color:var(--ink);border:1px solid #64748b;border-radius:4px}
button[aria-pressed=true]{border-color:var(--link)}a{color:var(--link);text-underline-offset:3px}:focus-visible{outline:2px solid var(--link);outline-offset:3px}
.muted,.location{color:var(--muted);font-size:.9rem}.location,code,pre{font-family:ui-monospace,monospace;overflow-wrap:anywhere}
a.location{color:var(--link);font-family:inherit;font-size:1rem}
.counts,.scores{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;margin:12px 0}
.card b{display:block;font-size:1.35rem;margin-top:6px}.card p{margin:6px 0 0}.panel,fieldset{margin:16px 0}
nav.panel{margin:0}.content{min-width:0}.finding{margin:12px 0;line-height:1.45}
.finding[data-kind=FAKE]{border-color:#9f1239}.finding[data-kind=WEAK]{border-color:#92400e}
.finding header,.links,.filters{display:flex;flex-wrap:wrap;align-items:center;gap:10px}.finding header{margin-bottom:10px}
.tag{border-radius:4px;padding:3px 8px;background:#31202c;color:var(--fake);font-weight:600}
[data-kind=WEAK] .tag{color:var(--weak);background:#362d17}[data-kind=INVALID] .tag{color:var(--muted);background:var(--bg)}
details{margin:10px 0}summary{cursor:pointer}pre{white-space:pre-wrap;background:var(--bg);padding:12px;border-radius:6px;font-size:.9rem;line-height:1.6}
.source-line{display:block}.selected-line{background:#334155;color:var(--ink)}.hidden{display:none!important}#nav-toggle{display:none}
@media (max-width: 720px){main{padding:16px}.layout{display:flex;flex-direction:column;gap:12px}nav{position:static;width:100%;max-height:none}#nav-toggle{display:block;width:auto;margin:0}nav h2,nav:not(.open) #nav-items{display:none}.content{width:100%}.counts,.scores{grid-template-columns:repeat(2,minmax(0,1fr))}}
`;

function escape(value: string): string {
  return value.replace(
    /[&<>'"]/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[
        c
      ] ?? c,
  );
}

function position(
  source: string,
  offset: number,
): { line: number; column: number } {
  const prefix = source.slice(0, offset);
  const lines = prefix.split('\n');
  return { line: lines.length, column: (lines.at(-1)?.length ?? 0) + 1 };
}

export function renderOwnedHtml(
  result: AuditResult,
  locale: ReportLocale,
  sources: ReportSources,
  localize: FindingCopy,
  evidenceHtml?: string,
): string {
  const t = copy[locale];
  const tests = new Map<string, IdentifiedTestCase>();
  for (const test of result.tests) {
    const identified = test as Partial<IdentifiedTestCase>;
    if (
      identified.testId &&
      identified.relativeFilePath !== undefined &&
      identified.registrationOffset !== undefined &&
      identified.callbackOffset !== undefined
    ) {
      tests.set(identified.testId, test as IdentifiedTestCase);
    }
  }

  const panels = new Map<string, { id: string; html: string }>();
  function sourceLink(
    label: string,
    path: string,
    displayPath: string,
    line: number,
    offset?: number,
  ): string {
    const source = sources.get(path);
    const pos =
      source !== undefined && offset !== undefined && offset <= source.length
        ? position(source, offset)
        : undefined;
    const targetLine = pos?.line ?? line;
    const key = JSON.stringify([path, offset ?? 'line:' + targetLine]);
    let panel = panels.get(key);
    if (!panel) {
      const id = 'source-' + panels.size;
      const location =
        displayPath + ':' + targetLine + (pos ? ':' + pos.column : '');
      const lines = source?.split('\n');
      const excerpt = lines
        ? lines
            .slice(Math.max(0, targetLine - 3), targetLine + 2)
            .map((value, index) => {
              const number = Math.max(1, targetLine - 2) + index;
              return `<span class="source-line${number === targetLine ? ' selected-line' : ''}">${number}  ${escape(value)}</span>`;
            })
            .join('')
        : '';
      panel = {
        id,
        html: `<details class="panel source-panel" id="${id}"><summary>${escape(t.source + ' · ' + location)}</summary>${excerpt ? '<pre>' + excerpt + '</pre>' : ''}</details>`,
      };
      panels.set(key, panel);
    }
    const location =
      displayPath + ':' + targetLine + (pos ? ':' + pos.column : '');
    return `<a class="location" href="#${panel.id}" data-source>${escape(label + ' · ' + location)}</a>`;
  }

  const cards = result.findings
    .map((finding) => {
      const owner = finding.testId ? tests.get(finding.testId) : undefined;
      const ownerLink = owner
        ? sourceLink(
            t.owner + ' · ' + owner.name,
            owner.filePath,
            owner.relativeFilePath,
            owner.line,
            owner.registrationOffset,
          )
        : '';
      const evidencePath =
        owner?.filePath === finding.filePath
          ? owner.relativeFilePath
          : finding.filePath;
      const evidenceLink = sourceLink(
        t.evidence,
        finding.filePath,
        evidencePath,
        finding.line,
        finding.evidenceOffset,
      );
      const localized = localize(finding, locale);
      return `<article class="finding" data-kind="${escape(finding.classification)}" data-rule="${escape(finding.ruleId)}"><header><span class="tag">${escape(finding.classification)}</span><code>${escape(finding.ruleId)}</code></header><p>${escape(localized.message)}</p><div class="links">${ownerLink}${evidenceLink}</div><details><summary>${escape(t.remediation)}</summary><p>${escape(localized.remediation)}</p></details></article>`;
    })
    .join('');

  const rules = new Map<string, number>();
  for (const finding of result.findings)
    rules.set(finding.ruleId, (rules.get(finding.ruleId) ?? 0) + 1);
  const navigation = [...rules.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(
      ([rule, count]) =>
        `<button type="button" class="nav-rule" data-rule="${escape(rule)}" aria-pressed="false">${escape(rule)} · ${count}</button>`,
    )
    .join('');
  const countCards = [
    [t.callbacks, result.tests.length],
    ['FAKE', result.summary.fake],
    ['WEAK', result.summary.weak],
    ['INVALID', result.summary.invalid],
    ['UNASSESSED', result.summary.unassessed],
  ]
    .map(
      ([label, value]) =>
        `<div class="card">${escape(String(label))}<b>${value}</b></div>`,
    )
    .join('');
  const scope = result.scope
    ? `<p>${escape(t.scopeCounts(result.scope))}</p><p class="muted">${escape(t.registrations(result.scope))}</p>`
    : `<p>${escape(t.scopeUnavailable)}</p>`;
  const critical = result.findings.filter(
    (f) => f.severity === 'CRITICAL',
  ).length;
  const warning = result.findings.filter(
    (f) => f.severity === 'WARNING',
  ).length;
  const scoreCards = [
    [
      t.ftr,
      result.summary.fakeTestRatio.toFixed(2) + '%',
      t.ftrNote +
        ' ' +
        result.summary.fake +
        ' / ' +
        result.summary.assessed +
        (result.summary.assessed === 0 ? ' ' + t.noAssessed : ''),
    ],
    [
      t.trust,
      result.summary.trustScore + '/100',
      t.trustNote +
        (locale === 'en'
          ? ' ' + critical + ' critical · ' + warning + ' warning'
          : ' ' + critical + ' 条严重 · ' + warning + ' 条警告'),
    ],
  ]
    .map(
      ([label, value, note]) =>
        `<div class="card">${escape(label!)}<b>${escape(value!)}</b><p class="muted">${escape(note!)}</p></div>`,
    )
    .join('');
  const options = [
    ['', t.all],
    ['FAKE', 'FAKE'],
    ['WEAK', 'WEAK'],
    ['INVALID', 'INVALID'],
  ]
    .map(
      ([value, label]) => `<option value="${value}">${escape(label!)}</option>`,
    )
    .join('');

  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AI Test Auditor</title><style>${styles}</style></head><body><main>
<h1>AI Test Auditor</h1><div class="layout"><nav class="panel" aria-label="${escape(t.navigation)}"><h2>${escape(t.navigation)}</h2><button id="nav-toggle" type="button" aria-expanded="false" aria-controls="nav-items">${escape(t.navigation)}</button><div id="nav-items">${navigation}</div></nav>
<section class="content"><p class="muted">${escape(t.notice)}</p><h2>${escape(t.counts)}</h2><div class="counts">${countCards}</div>
<section class="panel"><h2>${escape(t.scope)}</h2>${scope}</section><h2>${escape(t.scores)}</h2><div class="scores">${scoreCards}</div>
<fieldset><legend>${escape(t.filter)}</legend><div class="filters"><label>${escape(t.classification)} <select id="classification">${options}</select></label><button id="reset" type="button">${escape(t.reset)}</button><span id="active-rule" class="muted"></span></div></fieldset>
<section id="findings" aria-live="polite">${cards}<p id="empty" role="status" class="${result.findings.length ? 'hidden' : ''}">${escape(result.findings.length ? t.noResults : t.noFindings)}</p></section>
${[...panels.values()].map((p) => p.html).join('')}${evidenceHtml ?? ''}</section></div></main>
<script>
const q=s=>document.querySelector(s), findings=[...document.querySelectorAll('.finding')], rules=[...document.querySelectorAll('.nav-rule')];let selectedRule='';
function filter(){let count=0;for(const item of findings){const visible=(!q('#classification').value||item.dataset.kind===q('#classification').value)&&(!selectedRule||item.dataset.rule===selectedRule);item.classList.toggle('hidden',!visible);if(visible)count++}q('#empty').classList.toggle('hidden',count>0);q('#active-rule').textContent=selectedRule;for(const rule of rules)rule.setAttribute('aria-pressed',String(rule.dataset.rule===selectedRule))}
for(const rule of rules)rule.onclick=()=>{selectedRule=selectedRule===rule.dataset.rule?'':rule.dataset.rule;filter()};
q('#classification').onchange=filter;q('#reset').onclick=()=>{selectedRule='';q('#classification').value='';filter()};
q('#nav-toggle').onclick=()=>{const open=q('nav').classList.toggle('open');q('#nav-toggle').setAttribute('aria-expanded',String(open))};
for(const link of document.querySelectorAll('[data-source]'))link.onclick=()=>{const target=document.getElementById(link.getAttribute('href').slice(1));if(target){target.open=true;target.querySelector('summary').focus({preventScroll:true})}};
</script></body></html>`;
}
