<!--
[OUTPUT]: 项目主题变量与可视组件/图标预览规则；源码清单保持原文外链。
[INPUT]: 当前项目组件导出与构建期源码索引。
[OUTPUT]: 页面组合的维护入口、真实依赖与使用位置。
[POS]: 公开设计系统页面组件文档。
[PROTOCOL]: 更新时同步本目录 .folder.md。
-->
# 项目卡片

上方直接预览通讯录的 `ContactProfileSection`、`ContactProfileCard` 与 `ContactProfileRow`，使用项目原样式。点击编辑可修改示例名称，状态仅保存在预览中。

它们组合通用 [Card](/components/card)、[Button](/components/button) 与资料行，承担项目资料分区职责。WorkCard 组合 Card、Button、Avatar 等显示工作；EmployeeTaskBoard 组合 Card、ScrollArea、Kanban 和任务菜单。这两个依赖宿主的组合目前仍提供源码索引。

任务看板的滚动渐隐来自 `scroll-fade-t`、`scroll-fade-6` 工具类，没有导入 ScrollFade React 组件。下方维护信息依据实际源码列出组合依赖。
