<!--
[OUTPUT]: 项目 rounded 与 shadow 档位直接比较；Separator 独立为基础组件。
[OUTPUT]: 项目主题变量与可视组件/图标预览规则；源码清单保持原文外链。
[INPUT]: BOAI共享组件与现行设计约定。
[OUTPUT]: shape公开设计指南；只包含开发者使用信息。
[POS]: ai-docs/design-system公开内容白名单。
[PROTOCOL]: 一旦本文件变化，必须同步更新Header，并上浮检查所属目录.folder.md。
-->
# 圆角与阴影

每档样张直接使用项目主题映射，圆角标注实际 px 值，阴影展示当前明暗主题下的真实效果。

<h2 id="spacing">间距</h2>

间距沿用 Tailwind 的 0.25rem 标尺：gap-1、gap-2、gap-3、gap-4、gap-6、gap-8。分割线组件独立见 [Separator](/components/separator)。
