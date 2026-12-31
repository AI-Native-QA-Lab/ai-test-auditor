<div align="right"><strong>English</strong> · <a href="./zh/visual-report-baseline.md">简体中文</a></div>

# Report visual baseline

**Status: prototype approved and implemented locally.** TASK-027 keeps the existing dark report style. The ownership view is available through explicit schema v2. The default HTML remains source-free.

## Acceptance baseline

- Show extracted callbacks, FAKE, WEAK, INVALID and UNASSESSED counts before scores. Explain the extraction scope, FTR denominator and per-finding Trust Score deductions.
- Each owned finding links to its test registration and real evidence location, including shared helpers. Parser findings have only an evidence link.
- Keep rule navigation, classification filtering, reset and remediation disclosure keyboard accessible. Collapse navigation on narrow screens.
- Compare prototype and implementation with the same data, language, state, zoom and viewport. Check spacing, typography, color, focus, links and overflow.

## Verification summary

Verified across desktop (`1440 × 900`, English findings), mobile (`390 × 844`, English findings), and Chinese parser error (`1440 × 900`) viewports.

The production view preserves the layout, colors and responsive navigation. It shows actual rule copy, detailed scope counts and source columns. Source links open an escaped excerpt around the selected line. The browser verified rule and classification filtering and navigation to both a shared helper and a test registration. Parser findings have no owner link. The static prototype HTML and PNG captures were removed before merge to keep repository history lightweight.
