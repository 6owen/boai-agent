/*
 * [INPUT]: Build-time product component and icon inventory.
 * [OUTPUT]: Fumadocs catalogs grouped by responsibility, with real composition dependencies; raw inventory opens externally.
 * [POS]: Design catalog; desktop modules are indexed without executing business actions.
 * [PROTOCOL]: Update src/.folder.md with discovery changes.
 */
import { useEffect, useState, type ComponentType } from 'react'
import { useLocation, useSearchParams } from 'react-router'
import { Accordions, Accordion } from 'fumadocs-ui/components/accordion'
import content, { type ComponentLayer } from 'virtual:boai-design-content'
import * as Icons from '@boai/ui/icons'
import { buttonVariants } from 'fumadocs-ui/components/ui/button'
import { copyText } from './preview'
const sourceUrl = (path: string) => `https://github.com/6owen/boai-agent/blob/main/${path}`
export function SourceCatalog({ layer, sources }: { layer?: ComponentLayer; sources?: string[] }) {
  const { hash } = useLocation()
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const selectedLayer = layer ?? params.get('layer') ?? '全部'
  const [open, setOpen] = useState<string[]>([])
  useEffect(() => {
    if (!hash) return
    setOpen(previous => [...new Set([...previous, hash.slice(1)])])
    document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' })
  }, [hash])
  const entries = content.inventory.components.filter(item => (!layer || item.layer === layer) && (!sources || sources.includes(item.source)))
  const items = entries.filter(item => (selectedLayer === '全部' || item.layer === selectedLayer) && `${item.name} ${item.purpose} ${item.source} ${item.import} ${item.exports.join(' ')} ${item.usedBy.join(' ')}`.toLowerCase().includes(query.trim().toLowerCase()))
  const changeFilter = (key: string, value: string) => setParams(previous => {
    const next = new URLSearchParams(previous)
    if (value && value !== '全部') next.set(key, value); else next.delete(key)
    return next
  }, { replace: true })
  return <section className="source-catalog" aria-label="源码组件清单">
    <input className="w-full rounded-lg border bg-fd-background px-3 py-2 text-sm" aria-label="搜索源码组件" value={query} onChange={e => changeFilter('q', e.target.value)} placeholder="搜索组件、用途、维护路径或使用文件…" />
    {!layer && <div className="example-row">{['全部', '基础组件', '页面组件'].map(value => <button type="button" key={value} className={buttonVariants({ variant: selectedLayer === value ? 'secondary' : 'ghost', size: 'sm' })} aria-pressed={selectedLayer === value} onClick={() => changeFilter('layer', value)}>{value}</button>)}</div>}
    <p>{items.length} / {entries.length} 个 TSX 导出模块 · <a href="/inventory.json" download>完整 JSON</a> · <a href="/inventory-export.md" download>完整清单 Markdown</a></p>
    {(['基础组件', '页面组件'] as const).map(group => {
      const grouped = items.filter(item => item.layer === group)
      return grouped.length > 0 && <section key={group} aria-label={`${group}条目`}>
        <h2>{group} <span className="text-fd-muted-foreground">（{grouped.length}）</span></h2>
        <Accordions value={open} onValueChange={value => setOpen(value.filter((item): item is string => typeof item === 'string'))}>{grouped.map(item => <Accordion id={item.id} value={item.id} key={item.id} title={<span><strong>{item.name}</strong><small>{item.kind} · {item.preview ? '已有分组交互预览' : '已索引，未提供独立预览'}</small><code>{item.source}</code></span>}>
          <p>{item.purpose}</p>
          <p><a href={sourceUrl(item.source)} target="_blank" rel="noreferrer">维护源码 ↗</a> · <a href={item.preview ?? sourceUrl(item.source)}>条目链接</a>{item.preview && <> · <a href={item.preview}>交互预览与用法</a></>}</p>
          <p>导入路径：<code>{item.import}</code></p>
          <p>实际导出：{item.exports.join('、')}</p>
          {item.types.length > 0 && <p>类型：{item.types.join('、')}</p>}
          <h3>组合依赖</h3>
          {item.dependencies.length ? <ul>{item.dependencies.map(dependency => <li key={dependency.source}><a href={dependency.url}>{dependency.name}</a> · {dependency.layer}</li>)}</ul> : <p>未发现目录内的静态组件值依赖；原生元素、外部库与样式工具类不计入组件依赖。</p>}
          <h3>直接导入与重导出位置</h3>
          {item.usedBy.length ? <ul>{item.usedBy.map(path => <li key={path}><a href={sourceUrl(path)}><code>{path}</code></a></li>)}</ul> : <p>扫描范围内未发现静态直接导入；动态加载和运行时路径需单独核对。</p>}
        </Accordion>)}</Accordions>
      </section>
    })}
    {!items.length && <p role="status">没有匹配的组件。</p>}
  </section>
}
const iconGroups = [...new Map(content.inventory.icons.map(item => [item.id, item])).values()]
  .sort((a, b) => a.id.localeCompare(b.id))
export function IconCatalog() {
  const { hash } = useLocation()
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'center' }) }, [hash])
  const [query, setQuery] = useState('')
  const items = iconGroups.filter(item => content.inventory.icons.some(alias => alias.id === item.id && `${alias.name} ${alias.id}`.toLowerCase().includes(query.trim().toLowerCase())))
  return <section className="not-prose" aria-label="图标总览">
    <input className="w-full rounded-lg border bg-fd-background px-3 py-2 text-sm" aria-label="搜索图标" placeholder="搜索图标，例如 carbon:add…" value={query} onChange={e => setQuery(e.target.value)} />
    <p className="my-4 text-sm text-fd-muted-foreground">{items.length} 个图标 · 点击复制调用</p>
    <div className="icon-catalog">{items.map(item => {
      const Icon = Icons[item.name as keyof typeof Icons] as ComponentType
      return <button type="button" className="icon-tile" key={item.id} aria-label={`复制 ${item.id} 调用`} onClick={() => void copyText(item.code)}>
        {content.inventory.icons.filter(alias => alias.id === item.id).map(alias => <span id={`icon-${alias.name}`} key={alias.name} className="icon-anchor" />)}
        <Icon /><span className="icon-label">{item.id}</span>
      </button>
    })}</div>
    {!items.length && <p role="status">没有匹配的图标。</p>}
  </section>
}
