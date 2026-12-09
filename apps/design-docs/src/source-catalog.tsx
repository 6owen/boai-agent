/*
 * [INPUT]: Build-time product component and icon inventory.
 * [OUTPUT]: Searchable source modules, usage locations and offline icon gallery.
 * [POS]: Design catalog; desktop modules are indexed without executing business actions.
 * [PROTOCOL]: Update src/.folder.md with discovery changes.
 */
import { useEffect, useState, type ComponentType } from 'react'
import { useLocation } from 'react-router'
import content from 'virtual:boai-design-content'
import * as Icons from '@boai/ui/icons'
import { Input } from '@boai/ui/input'
import { Button } from '@boai/ui/button'
import { copyText, CodeSample } from './preview'
const sourceUrl = (path: string) => `https://github.com/6owen/boai-agent/blob/main/${path}`
export function SourceCatalog() {
  const { hash } = useLocation()
  useEffect(() => {
    const target = document.getElementById(hash.slice(1))
    if (target instanceof HTMLDetailsElement) { target.open = true; target.scrollIntoView({ block: 'start' }) }
  }, [hash])
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('全部')
  const items = content.inventory.components.filter(item => (kind === '全部' || item.kind === kind) && `${item.source} ${item.exports.join(' ')} ${item.usedBy.join(' ')}`.toLowerCase().includes(query.trim().toLowerCase()))
  return <section className="source-catalog" aria-label="源码组件清单">
    <Input aria-label="搜索源码组件" value={query} onChange={e => setQuery(e.target.value)} placeholder="搜索组件、维护路径或使用文件…" />
    <div className="example-row">{['全部', ...new Set(content.inventory.components.map(item => item.kind))].map(value => <Button key={value} size="sm" variant={kind === value ? 'secondary' : 'ghost'} aria-pressed={kind === value} onClick={() => setKind(value)}>{value}</Button>)}</div>
    <p>{items.length} / {content.inventory.components.length} 个 TSX 导出模块 · <a href="/inventory.json" download>JSON</a> · <a href="/inventory-export.md" download>完整清单 Markdown</a></p>
    {items.map(item => <details id={item.id} key={item.id}><summary><strong>{item.exports.filter(name => /^[A-Z]/.test(name)).join('、') || item.exports.join('、')}</strong><small>{item.kind} · {item.preview ? '已有分组交互预览' : '已索引，未提供独立预览'}</small><code>{item.source}</code></summary>
      <p><a href={sourceUrl(item.source)} target="_blank" rel="noreferrer">维护源码 ↗</a> · <a href={`#${item.id}`}>条目链接</a>{item.preview && <> · <a href={item.preview}>交互预览与用法</a></>}</p>
      <p>实际导出：{item.exports.join('、')}</p>
      {item.types.length > 0 && <p>类型：{item.types.join('、')}</p>}
      <h3>直接导入与重导出位置</h3>
      {item.usedBy.length ? <ul>{item.usedBy.map(path => <li key={path}><a href={sourceUrl(path)}><code>{path}</code></a></li>)}</ul> : <p>扫描范围内未发现静态直接导入；动态加载和运行时路径需单独核对。</p>}
    </details>)}
    {!items.length && <p role="status">没有匹配的组件。</p>}
  </section>
}
export function IconCatalog() {
  const [query, setQuery] = useState('')
  const items = content.inventory.icons.filter(item => `${item.name} ${item.id} ${item.className}`.toLowerCase().includes(query.toLowerCase()))
  return <section aria-label="图标总览"><Input aria-label="搜索图标" placeholder="搜索名称或 Carbon / Solar 标识…" value={query} onChange={e => setQuery(e.target.value)} /><p>{items.length} / {content.inventory.icons.length} 个共享图标导出（同一图形可能有多个兼容名称）</p><div className="icon-catalog">{items.map(item => {
    const Icon = Icons[item.name as keyof typeof Icons] as ComponentType
    return <div id={`icon-${item.name}`} key={item.name}><Icon /><strong>{item.name}</strong><code>{item.id}</code><Button size="xs" variant="ghost" onClick={() => void copyText(item.code)}>复制调用</Button><details><summary>用法</summary><CodeSample code={item.code} /></details></div>
  })}</div>{!items.length && <p role="status">没有匹配的图标。</p>}</section>
}
