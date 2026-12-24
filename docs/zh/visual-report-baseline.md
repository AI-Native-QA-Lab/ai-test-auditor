<div align="right"><a href="../visual-report-baseline.md">English</a> · <strong>简体中文</strong></div>

# 报告视觉基线

**状态为原型已获批准并在本地实现。** TASK-027 保留现有深色报告风格。归属视图通过显式选择 schema v2 使用。默认 HTML 不包含源码。

打开[交互原型](../prototypes/report-ownership.html)可切换语言和状态。[视口预览](../prototypes/report-preview.html)默认使用 1440 × 900。添加 `?view=mobile` 可查看 390 × 844，添加 `?state=parser&lang=zh` 可查看中文解析错误状态。预览控件仅用于原型。

## 验收基线

- 在分数前展示已提取回调、FAKE、WEAK、INVALID 和 UNASSESSED 数量。解释提取范围、FTR 分母和逐 Finding 扣除的 Trust Score 分数。
- 每个有归属的 Finding 均链接到测试注册和真实证据位置，包括共享 Helper。Parser Finding 仅提供证据链接。
- 规则导航、分类筛选、重置和修复建议展开支持键盘操作。窄屏折叠导航。
- 在相同数据、语言、状态、缩放和视口下比较原型与实现。检查间距、排版、颜色、焦点、链接和溢出。

## 视觉证据

| 状态         | 视口             | 原型                                           | 实现                                                |
| ------------ | ---------------- | ---------------------------------------------- | --------------------------------------------------- |
| 英文发现项   | 1440 × 900，100% | [宽屏](../prototypes/report-wide.png)          | [宽屏](../prototypes/implemented-wide.png)          |
| 英文发现项   | 390 × 844，100%  | [移动端](../prototypes/report-mobile.png)      | [移动端](../prototypes/implemented-mobile.png)      |
| 中文解析错误 | 1440 × 900，100% | [解析错误](../prototypes/report-parser-zh.png) | [解析错误](../prototypes/implemented-parser-zh.png) |

实现保留布局、颜色和响应式导航。实现移除了原型预览控件，并展示真实规则说明、详细范围计数与源码列号。源码链接打开经过转义的选中行附近片段。浏览器已验证规则和分类筛选，以及共享 Helper 和测试注册的位置跳转。Parser Finding 没有所属测试链接。

运行 `npm run build` 后，可用 `node docs/prototypes/generate-report-preview.mjs <output-directory>` 重新生成实现预览。打开生成的 `preview.html` 并使用相同查询参数。样例源码不会执行。
