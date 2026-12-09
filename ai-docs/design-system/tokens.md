<!--
[INPUT]: BOAI共享实现及受控示例。
[OUTPUT]: 公开组件使用、API入口与验证边界。
[POS]: ai-docs/design-system公开文档。
[PROTOCOL]: 修改时同步Header及所属.folder.md。
-->
# Tokens

项目明暗默认值来自 `@boai/tokens` 的 foundationVariables；表内同时枚举共享 UI 的 Tailwind 别名和锁定 Tailwind 默认标尺。按来源可筛选项目语义、映射或框架标尺，浅色与深色始终并列。组件作用域 CSS 声明在表末单独查看，不冒充全局默认值。

## 使用语义变量

使用 `var(--foreground)` 表达正文，用 `var(--primary)` 表达主操作。Card 的表面边缘使用 `shadow-control`；普通结构边缘使用 `border`，分割线使用 `shadow-divider`。不要把所有 border 都替换成同一种粗描边。

## 默认值与预览值

这里公布的是包的默认明暗值。组件预览的 UI、正文、代码字号可以独立调整，但不改写此表；应用实际偏好由宿主管理。Alias 展示原引用和解析后的值。`calc()`、阴影和字体列表保留 CSS 表达式，不伪称为静态像素结果。

## 导出

- [tokens.json](/tokens.json)：完整全局变量、别名、工具类、用途、来源和局部声明。
- [foundation.css](/foundation.css)：仅项目 foundation 变量生成的明暗主题 CSS；不包含 Tailwind 默认标尺与局部声明。
- [Token Markdown](/foundations/tokens.md)：包含完整数值表，供人和 Agent 阅读。
- [DESIGN.md](/DESIGN.md)：简明设计规则。

颜色对比度只对列明的默认前景/背景组合计算，不代替实际产品的完整无障碍检查。
