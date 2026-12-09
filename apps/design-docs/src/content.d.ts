/*
 * [OUTPUT]: 独立组件分类、紧凑总览与原生预览样式；基础尺度使用项目映射。
 * [OUTPUT]: 项目主题变量、真实样例画廊与独立原文导出同步，保留默认文档组件。
 * [OUTPUT]: 基础/页面职责分类、组合依赖、导航与全量目录类型。
 * [INPUT]: 显式公开目录生成的虚拟模块。
 * [OUTPUT]: 站点内容、Fumadocs编译文档与组件索引的类型合同。
 * [POS]: 设计站构建期内容类型。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新Header，并上浮检查所属目录.folder.md。
 */
declare module 'virtual:boai-design-content' {
  export type ComponentLayer = '基础组件' | '页面组件'
  export interface DesignPage { navigation?: boolean; layer?: ComponentLayer; sources?: string[]; previewSources?: string[]; slug: string; path: string; title: string; section: string; description: string; file: string; example: string; body: string }
  export interface DesignComponent { layer: ComponentLayer; name: string; slug: string; status: string; import: string; exports: string[]; types: string[]; source: string }
  export const documents: Record<string, {
    default: import('react').ComponentType<{ components?: import('mdx/types').MDXComponents }>
    toc: import('fumadocs-core/toc').TOCItemType[]
  }>
  export interface SourceComponent { layer: ComponentLayer; name: string; purpose: string; import: string; dependencies: { source: string; name: string; layer: ComponentLayer; url: string }[]; id: string; source: string; exports: string[]; types: string[]; kind: string; usedBy: string[]; preview: string | null }
  export type InventoryToken = import('@boai/tokens').TokenRow & { scope: string; usage: string[]; aliases: string[] }
  export interface Inventory { themeTokens: InventoryToken[]; components: SourceComponent[]; icons: { name: string; id: string; className: string; code: string }[]; tokens: InventoryToken[]; scoped: { name: string; value: string; scope: string; source: string; line: number }[] }
  const content: { redirects: Record<string, string>; sections: string[]; version: string; pages: DesignPage[]; components: DesignComponent[]; inventory: Inventory }
  export default content
}
