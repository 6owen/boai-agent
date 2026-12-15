<!--
[OUTPUT]: 项目主题变量与可视组件/图标预览规则；源码清单保持原文外链。
[INPUT]: BOAI共享实现及受控示例。
[OUTPUT]: 公开组件使用、API入口与验证边界。
[POS]: ai-docs/design-system公开文档。
[PROTOCOL]: 修改时同步Header及所属.folder.md。
-->
# Tokens

本页只展示项目主题 CSS 中定义的变量。BOAI 的主题入口是 `@boai/tokens` 生成的 `foundation.css`，等同于一般 shadcn 项目的 `globals.css`；不混入 Tailwind 内置色阶、重复映射或组件局部声明。

默认查看颜色；通过类型切换查看项目实际定义的排版、表面、圆角和阴影。每个变量并排显示默认浅色与深色值，点击变量名可复制。工具类映射作为同一行的使用方式。

## 使用语义变量

使用 `var(--foreground)` 表达正文，用 `var(--primary)` 表达主操作。Card 的边缘使用 `shadow-control`；普通结构边缘使用 `border`，分割线使用 `shadow-divider`。

## 导出

- [foundation.css](/foundation.css)：完整项目明暗主题，可直接复制或下载。
- [tokens.json](/tokens.json)：与主题 CSS 一致的变量、默认值和用途。
- [Token Markdown](/foundations/tokens.md)：同源数值表，供人和 Agent 阅读。
- <a href="/DESIGN.md" target="_blank" rel="noreferrer">DESIGN.md ↗</a>：设计规则原文。

默认值不会随组件预览中的字号调整而改变；实际应用偏好由宿主管理。完整源码扫描记录保留在顶部原始组件索引中。
