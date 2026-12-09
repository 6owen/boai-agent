/*
 * [INPUT]: 白名单组件元数据。
 * [OUTPUT]: Fumadocs Cards 呈现共享组件检索结果与独立 API 锚点。
 * [POS]: Design组件总览。
 * [PROTOCOL]: 修改时同步Header与所属.folder.md。
 */
import { useState } from 'react'
import { Cards, Card } from 'fumadocs-ui/components/card'
import content from 'virtual:boai-design-content'
export function ComponentCatalog() {
 const [query,setQuery] = useState('')
 const items=content.components.filter(item => `${item.name} ${item.import} ${item.exports.join(' ')}`.toLowerCase().includes(query.trim().toLowerCase()))
 return <section className="component-catalog" aria-label="全部组件"><input className="w-full rounded-lg border bg-fd-background px-3 py-2 text-sm" aria-label="搜索组件" placeholder="搜索组件名或导出，例如 Switch、Composer…" value={query} onChange={event => setQuery(event.target.value)} /><p className="example-hint">{items.length} / {content.components.length} 个公开入口</p><Cards>{items.map(item => <Card href={`/${item.slug}#api-${item.import.split('/').pop()}`} key={item.import} title={item.name} description={item.import}>{item.status === 'compatibility' && <small>兼容入口</small>}</Card>)}</Cards>{!items.length && <p role="status">没有匹配的组件。</p>}</section>
}
