/*
 * [OUTPUT]: 独立组件分类、紧凑总览与原生预览样式；基础尺度使用项目映射。
 * [INPUT]: Shared documentation metadata and actual product examples.
 * [OUTPUT]: Visual galleries of primitive and composed components using native Fumadocs cards.
 * [POS]: Catalog overview; previews run in isolated documents with local fixture state.
 * [PROTOCOL]: Update src/.folder.md on changes.
 */
import { useState } from 'react'
import { useTheme } from 'next-themes'
import { Cards, Card } from 'fumadocs-ui/components/card'
import content, { type ComponentLayer } from 'virtual:boai-design-content'
import { hasExample } from './examples'
import { PreviewFrame } from './preview'
export function ComponentCatalog({ layer }: { layer?: ComponentLayer }) {
  const [query, setQuery] = useState('')
  const { resolvedTheme } = useTheme()
  const mode = resolvedTheme === 'dark' ? 'dark' : 'light'
  const entries = content.pages.filter(page => page.section === layer && hasExample(page.example))
  const items = entries.filter(page => `${page.title} ${page.description} ${content.inventory.components.filter(item => item.preview?.split('#')[0] === page.path).map(item => `${item.name} ${item.exports.join(' ')}`).join(' ')}`.toLowerCase().includes(query.trim().toLowerCase()))
  return <section className="component-catalog not-prose" aria-label={layer}>
    <input className="w-full rounded-lg border bg-fd-background px-3 py-2 text-sm" aria-label="搜索组件" placeholder="搜索组件样例，例如 Button、Tabs、Composer…" value={query} onChange={event => setQuery(event.target.value)} />
    <p className="my-4 text-sm text-fd-muted-foreground">{items.length} 个组件 · <a href="/inventory.json" target="_blank" rel="noreferrer">完整源码索引 ↗</a></p>
    <Cards className="catalog-cards">{items.map(page => <Card key={page.slug} data-gallery-item={page.example} title={<a href={page.path}>{page.title} →</a>}>
      <PreviewFrame gallery mode={mode} label={page.title} url={`/preview?${new URLSearchParams({ example: page.example, mode, compact: 'true' })}`} />
      <a className="mt-3 inline-block text-sm text-fd-primary" href={page.path}>查看详情 →</a>
    </Card>)}</Cards>
    {!items.length && <p role="status">没有匹配的组件样例。</p>}
  </section>
}
