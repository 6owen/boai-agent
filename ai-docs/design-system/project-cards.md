<!--
[INPUT]: 当前项目组件导出与构建期源码索引。
[OUTPUT]: 页面组合的维护入口、真实依赖与使用位置。
[POS]: 公开设计系统页面组件文档。
[PROTOCOL]: 更新时同步本目录 .folder.md。
-->
# 项目卡片与任务看板

基础层的 [Card](/components/card) 负责通用容器；WorkCard 组合 Card、Button、Avatar 等显示真实工作，EmployeeTaskBoard 组合 Card、ScrollArea、Kanban 和任务菜单。

任务看板的滚动渐隐来自 `scroll-fade-t`、`scroll-fade-6` 工具类；它没有导入 ScrollFade React 组件。下方依赖按实际源码列出，不把视觉上相似的组合视为同一实现。

这些业务组件依赖宿主数据与回调，目前提供源码索引；共享控件的交互预览可沿依赖链接打开。
