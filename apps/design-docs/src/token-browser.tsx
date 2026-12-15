/*
 * [OUTPUT]: 仅展示项目主题 CSS 变量，默认颜色表；完整主题可复制、下载。
 * [INPUT]: 公共示例目录、BOAI组件及共享字体/主题。
 * [OUTPUT]: 按需加载的独立文档预览与真实源码。
 * [POS]: 设计站展示层，无业务API。
 * [PROTOCOL]: 修改时同步Header与所属目录.folder.md。
 */
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { foundationCss, tokenGroups, type TokenRow } from '@boai/tokens'
import { buttonVariants } from 'fumadocs-ui/components/ui/button'
import { Accordions, Accordion } from 'fumadocs-ui/components/accordion'
import { DynamicCodeBlock } from 'fumadocs-ui/components/dynamic-codeblock'
import defaultMdxComponents from 'fumadocs-ui/mdx'
const Table = defaultMdxComponents.table
import { copyText } from './preview'
import { useLocation } from 'react-router'
import content from 'virtual:boai-design-content'
const rows = content.inventory.themeTokens
function Swatch({ row, mode }: { row: TokenRow; mode: 'light' | 'dark' }) {
 const value = mode === 'light' ? row.resolvedLight : row.resolvedDark
 const style: CSSProperties = row.type === 'color' ? {background:value} : row.type === 'shadow' ? {boxShadow:value} : row.type === 'radius' ? {borderRadius:value} : row.type === 'font' ? {fontFamily:value} : {}
 return <span className="token-swatch" data-type={row.type} style={style} aria-hidden="true">{row.type === 'font' ? 'Aa 字' : row.type === 'size' || row.type === 'number' ? value : ''}</span>
}
export function TokenBrowser() {
  const { hash } = useLocation()
  const [query, setQuery] = useState(''), [group, setGroup] = useState('color')
  useEffect(() => {
    if (!hash) return
    const row = rows.find(item => `#token-${item.name.slice(2)}` === hash)
    if (row) { setGroup(row.group); setQuery('') }
  }, [hash])
  const filtered = useMemo(() => rows.filter(row => (group === 'all' || row.group === group) && `${row.name} ${row.description} ${row.usage.join(' ')} ${row.aliases.join(' ')}`.toLowerCase().includes(query.trim().toLowerCase())), [query, group])
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' }) }, [hash, filtered])
  return <section className="token-browser" aria-label="Token 浏览器">
    <div className="token-filters">
      <input className="w-full rounded-lg border bg-fd-background px-3 py-2 text-sm" aria-label="搜索 Token" placeholder="搜索主题变量、工具类或用途…" value={query} onChange={event => setQuery(event.target.value)} />
      <select className="rounded-lg border bg-fd-background px-3 py-2 text-sm" aria-label="Token 分组" value={group} onChange={event => setGroup(event.target.value)}><option value="all">全部主题变量</option>{Object.entries(tokenGroups).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
      <p className="m-0 text-sm text-fd-muted-foreground">{filtered.length} 个{group === 'all' ? '主题' : tokenGroups[group as keyof typeof tokenGroups]}变量</p>
      <div className="flex items-center gap-4 text-sm"><button type="button" className={buttonVariants({ variant: 'secondary', size: 'sm' })} onClick={() => void copyText(foundationCss())}>复制主题 CSS</button><a href="/foundation.css" download>下载 CSS</a><a href="/tokens.json" download>JSON</a></div>
    </div>
    <Table><thead><tr><th>变量 / 用途</th><th>用法</th><th>浅色</th><th>深色</th></tr></thead><tbody>{filtered.map(row => <tr key={row.name} id={`token-${row.name.slice(2)}`}>
      <td><button type="button" className="token-name text-fd-primary" aria-label={`复制 ${row.name} 变量名`} onClick={() => void copyText(row.name)}>{row.name}</button><small>{row.description}</small></td>
      <td>{row.usage.map(value => <code key={value}>{value}</code>)}</td>
      {(['light', 'dark'] as const).map(mode => <td key={mode}><Swatch row={row} mode={mode} /><code>{row[mode]}</code></td>)}
    </tr>)}</tbody></Table>
    {!filtered.length && <p role="status">没有匹配的主题变量。</p>}
    <Accordions className="mt-6"><Accordion title="完整主题 CSS"><DynamicCodeBlock lang="css" code={foundationCss()} codeblock={{ title: 'foundation.css' }} /></Accordion></Accordions>
  </section>
}
