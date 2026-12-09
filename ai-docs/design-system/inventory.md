<!--
[INPUT]: 共享 UI、Electron renderer、文件浏览器和画板插件的 TS/TSX 源码。
[OUTPUT]: 所有 TSX 导出模块、静态导入/重导出位置及预览覆盖。
[POS]: 仅发布为 UTF-8 Markdown 的源码清单说明，不进入站内页面树。
[PROTOCOL]: 更新时同步本目录 .folder.md。
-->
# 组件索引

按职责分为**基础组件**与**页面组件**，与侧栏使用同一份分类。顶部“组件索引”在新标签页打开原始 JSON；本说明仅发布为 Markdown 原文，不作为站内阅读页。共享 UI、兼容入口、页面目录等仅表示源码来源，不作为这两类的替代。

清单自动扫描 `packages/ui/src`、`apps/electron/src/renderer`、`packages/file-explorer-plugin/src` 和 `packages/canvas-plugin/src` 中所有含值导出的 TSX 模块。类型与值导出分开记录；同名组件按完整源码路径区分，兼容重导出保留原入口。TSX 模块可能同时导出组件、Provider 与辅助函数，数量按模块统计，不等于独立视觉控件数量。

已有共享组件示例链接到原分组预览。依赖桌面 IPC、会话或业务数据的组件只建立源码索引，不执行其业务操作。直接使用位置解析相对导入、`@/`、`@boai/ui` 入口及重导出；它不是运行时覆盖报告，也不把间接依赖当成页面实际使用。

- [基础组件与交互预览](/components)
- [页面组件总览](/patterns)
- [CSS Token 全局表](/foundations/tokens)
- [离线图标总览](/icons)
- [下载完整清单](/inventory-export.md)
