/*
 * [INPUT]: Build-time product component and icon inventory.
 * [OUTPUT]: Fumadocs accordions for searchable source modules and offline icon usage.
 * [POS]: Design catalog; desktop modules are indexed without executing business actions.
 * [PROTOCOL]: Update src/.folder.md with discovery changes.
 */
import { useEffect, useState, type ComponentType } from 'react'
import { useLocation } from 'react-router'
import { Accordions, Accordion } from 'fumadocs-ui/components/accordion'
import content from 'virtual:boai-design-content'
import * as Icons from '@boai/ui/icons'
import { buttonVariants } from 'fumadocs-ui/components/ui/button'
import { copyText, CodeSample } from './preview'
const sourceUrl = (path: string) => `https://github.com/6owen/boai-agent/blob/main/${path}`
export function SourceCatalog() {
  const { hash } = useLocation()
  const [open, setOpen] = useState<string[]>([])
  useEffect(() => {
    if (!hash) return
    setOpen(previous => [...new Set([...previous, hash.slice(1)])])
    const target = document.getElementById(hash.slice(1))
    target?.scrollIntoView({ block: 'start' })
  }, [hash])
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('全部')
  const items = content.inventory.components.filter(item => (kind === '全部' || item.kind === kind) && `${item.source} ${item.exports.join(' ')} ${item.usedBy.join(' ')}`.toLowerCase().includes(query.trim().toLowerCase()))
  return <section className="source-catalog" aria-label="源码组件清单">
    <input className="w-full rounded-lg border bg-fd-background px-3 py-2 text-sm" aria-label="搜索源码组件" value={query} onChange={e => setQuery(e.target.value)} placeholder="搜索组件、维护路径或使用文件…" />
    <div className="example-row">{['全部', ...new Set(content.inventory.components.map(item => item.kind))].map(value => <button type="button" key={value}  className={buttonVariants({variant:kind === value ? 'secondary' : 'ghost',size:'sm'})} aria-pressed={kind === value} onClick={() => setKind(value)}>{value}</button>)}</div>
    <p>{items.length} / {content.inventory.components.length} 个 TSX 导出模块 · <a href="/inventory.json" download>JSON</a> · <a href="/inventory-export.md" download>完整清单 Markdown</a></p>
    <Accordions value={open} onValueChange={value => setOpen(value.filter((item): item is string => typeof item === 'string'))}>{items.map(item => <Accordion id={item.id} value={item.id} key={item.id} title={<span><strong>{item.exports.filter(name => /^[A-Z]/.test(name)).join('、') || item.exports.join('、')}</strong><small>{item.kind} · {item.preview ? '已有分组交互预览' : '已索引，未提供独立预览'}</small><code>{item.source}</code></span>}>
      <p><a href={sourceUrl(item.source)} target="_blank" rel="noreferrer">维护源码 ↗</a> · <a href={`#${item.id}`}>条目链接</a>{item.preview && <> · <a href={item.preview}>交互预览与用法</a></>}</p>
      <p>实际导出：{item.exports.join('、')}</p>
      {item.types.length > 0 && <p>类型：{item.types.join('、')}</p>}
      <h3>直接导入与重导出位置</h3>
      {item.usedBy.length ? <ul>{item.usedBy.map(path => <li key={path}><a href={sourceUrl(path)}><code>{path}</code></a></li>)}</ul> : <p>扫描范围内未发现静态直接导入；动态加载和运行时路径需单独核对。</p>}
    </Accordion>)}</Accordions>
    {!items.length && <p role="status">没有匹配的组件。</p>}
  </section>
}
export function IconCatalog() {
  const [query, setQuery] = useState('')
  const items = content.inventory.icons.filter(item => `${item.name} ${item.id} ${item.className}`.toLowerCase().includes(query.toLowerCase()))
  return <section aria-label="图标总览"><input className="w-full rounded-lg border bg-fd-background px-3 py-2 text-sm" aria-label="搜索图标" placeholder="搜索名称或 Carbon / Solar 标识…" value={query} onChange={e => setQuery(e.target.value)} /><p>{items.length} / {content.inventory.icons.length} 个共享图标导出（同一图形可能有多个兼容名称）</p><div className="icon-catalog">{items.map(item => {
    const Icon = Icons[item.name as keyof typeof Icons] as ComponentType
    return <div id={`icon-${item.name}`} key={item.name}><Icon /><strong>{item.name}</strong><code>{item.id}</code><button type="button"  className={buttonVariants({variant:'ghost',size:'sm'})} onClick={() => void copyText(item.code)}>复制调用</button><Accordions><Accordion title="用法"><CodeSample code={item.code} /></Accordion></Accordions></div>
  })}</div>{!items.length && <p role="status">没有匹配的图标。</p>}</section>
}
