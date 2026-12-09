/*
 * [OUTPUT]: Fumadocs 原生可滚动表格承载 Token 明暗值、检索与复制。
 * [INPUT]: 公共示例目录、BOAI组件及共享字体/主题。
 * [OUTPUT]: 按需加载的独立文档预览与真实源码。
 * [POS]: 设计站展示层，无业务API。
 * [PROTOCOL]: 修改时同步Header与所属目录.folder.md。
 */
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { tokenGroups, type TokenRow, type TokenGroup } from '@boai/tokens'
import { buttonVariants } from 'fumadocs-ui/components/ui/button'
import { Accordions, Accordion } from 'fumadocs-ui/components/accordion'
import defaultMdxComponents from 'fumadocs-ui/mdx'
const Table = defaultMdxComponents.table
import { copyText } from './preview'
import { useLocation } from 'react-router'
import content from 'virtual:boai-design-content'
const rows = content.inventory.tokens
function Swatch({ row, mode }: { row: TokenRow; mode: 'light' | 'dark' }) {
 const value = mode === 'light' ? row.resolvedLight : row.resolvedDark
 const style: CSSProperties = row.type === 'color' ? {background:value} : row.type === 'shadow' ? {boxShadow:value} : row.type === 'radius' ? {borderRadius:value} : row.type === 'font' ? {fontFamily:value} : {}
 return <span className="token-swatch" data-type={row.type} style={style} aria-hidden="true">{row.type === 'font' ? 'Aa 字' : row.type === 'size' || row.type === 'number' ? value : ''}</span>
}
function luminance(value: string) {
 if (!/^#[0-9a-f]{6}$/i.test(value)) return null
 const [r,g,b] = value.slice(1).match(/../g)!.map(channel => {const n=parseInt(channel,16)/255;return n <= .04045 ? n/12.92 : ((n+.055)/1.055)**2.4})
 return .2126*r+.7152*g+.0722*b
}
function ContrastPairs() {
 const pairs = [['foreground','background'],['muted-foreground','background'],['primary-foreground','primary'],['card-foreground','card'],['popover-foreground','popover']]
 return <Accordions className="mt-6"><Accordion title="查看默认文字配色的对比度"><p>使用默认不透明 sRGB 颜色计算。4.5:1 为普通正文 AA 的参考线；不代表整页或所有状态已经通过无障碍审查。</p><Table><thead><tr><th>前景 / 背景</th><th>浅色</th><th>深色</th></tr></thead><tbody>{pairs.map(([fg,bg]) => <tr key={fg}><td>{fg} / {bg}</td>{(['light','dark'] as const).map(mode => {
 const fore=rows.find(row => row.name === `--${fg}`)!, back=rows.find(row => row.name === `--${bg}`)!, a=luminance(mode === 'light' ? fore.resolvedLight : fore.resolvedDark), b=luminance(mode === 'light' ? back.resolvedLight : back.resolvedDark)
 const ratio=a === null || b === null ? null : (Math.max(a,b)+.05)/(Math.min(a,b)+.05)
 return <td key={mode}>{ratio === null ? '不适用' : `${ratio.toFixed(2)}:1 · ${ratio >= 4.5 ? '达到正文参考线' : '低于正文参考线'}`}</td>
 })}</tr>)}</tbody></Table></Accordion></Accordions>
}
export function TokenBrowser() {
 const { hash } = useLocation()
 useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' }) }, [hash])
 const [scope,setScope] = useState('all')
 const [query,setQuery]=useState(''), [group,setGroup]=useState('all')
 const filtered=useMemo(() => rows.filter(row => (scope === 'all' || row.scope === scope) && (group === 'all' || row.group === group) && `${row.name} ${row.description} ${row.references.join(' ')} ${row.usage.join(' ')} ${row.aliases.join(' ')} ${row.scope}`.toLowerCase().includes(query.trim().toLowerCase())),[query,group,scope])
 return <section className="token-browser" aria-label="Token 浏览器"><div className="example-row">{['all', ...new Set(rows.map(row => row.scope))].map(value => <button type="button" key={value}  className={buttonVariants({variant:scope === value ? 'secondary' : 'ghost',size:'sm'})} aria-pressed={scope === value} onClick={() => setScope(value)}>{value === 'all' ? '全部来源' : value}</button>)}</div><div className="token-filters"><input className="w-full rounded-lg border bg-fd-background px-3 py-2 text-sm" aria-label="搜索 Token" placeholder="搜索变量、工具类（bg-primary）或用途…" value={query} onChange={event => setQuery(event.target.value)} /><select className="rounded-lg border bg-fd-background px-3 py-2 text-sm" aria-label="Token 分组" value={group} onChange={event => setGroup(event.target.value)}><option value="all">全部类型</option>{Object.entries(tokenGroups).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></div><p className="example-hint">{filtered.length} / {rows.length} 个变量 · 下表为默认值。站点和组件预览中的字体调整不会改写默认值。</p><div className="example-row"><a href="/tokens.json" download>下载 JSON</a><a href="/foundation.css" download>下载 CSS</a><a href="/foundations/tokens.md">Markdown</a><a href="/DESIGN.md">DESIGN.md</a></div><Table><thead><tr><th>变量 / 用途</th><th>Tailwind 工具类 / CSS 用法</th><th>默认浅色</th><th>默认深色</th><th>引用 / 源码</th></tr></thead><tbody>{filtered.map(row => <tr key={row.name} id={`token-${row.name.slice(2)}`}><td><button type="button" className={buttonVariants({variant:'ghost',size:'sm',className:'token-name'})} aria-label={`复制 ${row.name} 变量名`} onClick={() => void copyText(row.name)}>{row.name}</button><p>{row.description}</p><small>{tokenGroups[row.group as TokenGroup]} · {row.type}</small><button type="button" className={buttonVariants({variant:'ghost',size:'sm'})}  onClick={() => void copyText(`var(${row.name})`)}>复制 var()</button></td><td>{row.usage.map(value => <code key={value}>{value}</code>)}{row.aliases.map(value => <a key={value} href={`#token-${value.slice(2)}`} onClick={() => {setGroup('all');setScope('all');setQuery('')}}>{value}</a>)}<small>{row.scope}</small></td>{(['light','dark'] as const).map(mode => <td key={mode}><Swatch row={row} mode={mode} /><code>{row[mode]}</code>{row[mode] !== (mode === 'light' ? row.resolvedLight : row.resolvedDark) && <small>解析后：{mode === 'light' ? row.resolvedLight : row.resolvedDark}</small>}<button type="button" className={buttonVariants({variant:'ghost',size:'sm'})}  aria-label={`复制 ${row.name} ${mode} 默认值`} onClick={() => void copyText(row[mode])}>复制值</button></td>)}<td><code>{row.source}</code>{row.references.map(reference => <a key={reference} href={`#token-${reference.slice(2)}`} onClick={() => {setGroup('all');setScope('all');setQuery('')}}>{reference}</a>)}</td></tr>)}</tbody></Table>{!filtered.length && <p role="status">没有匹配的 Token。</p>}<ContrastPairs /><Accordions className="mt-6"><Accordion title={`组件作用域变量 · ${content.inventory.scoped.length} 条 CSS 声明`}><p>以下为源码中的局部、状态与媒体条件声明。值随所在组件及条件变化，不作为默认全局明暗值。</p><Table><thead><tr><th>变量</th><th>声明值</th><th>作用域 / 来源</th></tr></thead><tbody>{content.inventory.scoped.filter(row => `${row.name} ${row.value} ${row.scope} ${row.source}`.toLowerCase().includes(query.trim().toLowerCase())).map((row, index) => <tr key={index}><td><code>{row.name}</code></td><td><code>{row.value}</code></td><td><code>{row.scope}</code><small>{row.source}:{row.line}</small></td></tr>)}</tbody></Table></Accordion></Accordions></section>
}
