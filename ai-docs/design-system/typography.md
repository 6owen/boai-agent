<!--
[OUTPUT]: 字体、字重及项目 text-xs 到 text-3xl 的实际尺寸样张。
[INPUT]: BOAI共享组件与现行设计约定。
[OUTPUT]: typography公开设计指南；只包含开发者使用信息。
[POS]: ai-docs/design-system公开内容白名单。
[PROTOCOL]: 一旦本文件变化，必须同步更新Header，并上浮检查所属目录.folder.md。
-->
# 字体与字号

字号样张使用项目 `packages/ui/src/theme.css` 中的 text-xs、text-sm、text-base、text-lg 等映射，标注浏览器实际计算的 px 值。字体由 `@boai/tokens` 提供，中文按系统字体回退。

完整变量见[设计 Token](/foundations/tokens#token-text-ui-body)。
