/*
 * [OUTPUT]: 源码组件与 Token 全量目录、工具类检索及官方代码高亮。
 * [INPUT]: 显式公开目录生成的虚拟模块。
 * [OUTPUT]: 站点内容、Fumadocs编译文档与组件索引的类型合同。
 * [POS]: 设计站构建期内容类型。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新Header，并上浮检查所属目录.folder.md。
 */
declare module 'virtual:boai-design-content' {
  export interface DesignPage { slug: string; path: string; title: string; section: string; description: string; file: string; example: string; body: string }
  export interface DesignComponent { name: string; slug: string; status: string; import: string; exports: string[]; types: string[]; source: string }
  export const documents: Record<string, {
    default: import('react').ComponentType<{ components?: import('mdx/types').MDXComponents }>
    toc: import('fumadocs-core/toc').TOCItemType[]
  }>
  export interface SourceComponent { id: string; source: string; exports: string[]; types: string[]; kind: string; usedBy: string[]; preview: string | null }
  export type InventoryToken = import('@boai/tokens').TokenRow & { scope: string; usage: string[]; aliases: string[] }
  export interface Inventory { components: SourceComponent[]; icons: { name: string; id: string; className: string; code: string }[]; tokens: InventoryToken[]; scoped: { name: string; value: string; scope: string; source: string; line: number }[] }
  const content: { version: string; pages: DesignPage[]; components: DesignComponent[]; inventory: Inventory }
  export default content
}
