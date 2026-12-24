<div align="right"><strong>English</strong> · <a href="./zh/visual-report-baseline.md">简体中文</a></div>

# Report visual baseline

**Status: prototype approved and implemented locally.** TASK-027 keeps the existing dark report style. The ownership view is available through explicit schema v2. The default HTML remains source-free.

Open the [interactive prototype](./prototypes/report-ownership.html) to switch language and state. The [viewport preview](./prototypes/report-preview.html) defaults to 1440 × 900. Add `?view=mobile` for 390 × 844, or `?state=parser&lang=zh` for the Chinese parser state. Preview controls are prototype-only.

## Acceptance baseline

- Show extracted callbacks, FAKE, WEAK, INVALID and UNASSESSED counts before scores. Explain the extraction scope, FTR denominator and per-finding Trust Score deductions.
- Each owned finding links to its test registration and real evidence location, including shared helpers. Parser findings have only an evidence link.
- Keep rule navigation, classification filtering, reset and remediation disclosure keyboard accessible. Collapse navigation on narrow screens.
- Compare prototype and implementation with the same data, language, state, zoom and viewport. Check spacing, typography, color, focus, links and overflow.

## Visual evidence

| State                 | Viewport         | Prototype                                   | Implementation                                   |
| --------------------- | ---------------- | ------------------------------------------- | ------------------------------------------------ |
| Findings, English     | 1440 × 900, 100% | [Wide](./prototypes/report-wide.png)        | [Wide](./prototypes/implemented-wide.png)        |
| Findings, English     | 390 × 844, 100%  | [Mobile](./prototypes/report-mobile.png)    | [Mobile](./prototypes/implemented-mobile.png)    |
| Parser error, Chinese | 1440 × 900, 100% | [Parser](./prototypes/report-parser-zh.png) | [Parser](./prototypes/implemented-parser-zh.png) |

The production view preserves the layout, colors and responsive navigation. It omits the prototype's preview controls and shows actual rule copy, detailed scope counts and source columns. Source links open an escaped excerpt around the selected line. The browser verified rule and classification filtering and navigation to both a shared helper and a test registration. Parser findings have no owner link.

The implementation previews can be regenerated after `npm run build` with `node docs/prototypes/generate-report-preview.mjs <output-directory>`. Open the generated `preview.html` with the same query parameters. The sample source is never executed.
