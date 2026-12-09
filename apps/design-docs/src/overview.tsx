/*
 * [OUTPUT]: 项目主题变量、真实样例画廊与独立原文导出同步，保留默认文档组件。
 * [INPUT]: Live theme, generated token inventory and real shared BOAI components.
 * [OUTPUT]: 原始组件索引通过新标签页外链打开。
 * [OUTPUT]: Visual overview of colors, type, spacing, radii and interactive specimens.
 * [POS]: Custom design specimens inside the standard Fumadocs page.
 * [PROTOCOL]: Update src/.folder.md when changing the overview.
 */
import type { CSSProperties } from 'react'
import { useTheme } from 'next-themes'
import { Heading } from 'fumadocs-ui/components/heading'
import { Cards, Card as DocCard } from 'fumadocs-ui/components/card'
import { Button, Badge, Card, CardHeader, CardTitle, CardDescription, CardContent } from '@boai/ui'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@boai/ui/tabs'
import { typographyVariables } from '@boai/tokens'
import content from 'virtual:boai-design-content'

const typography = typographyVariables()
const colors = ['primary', 'primary-foreground', 'background', 'foreground', 'card', 'muted', 'muted-foreground', 'border', 'accent', 'selection', 'success', 'warning', 'destructive', 'info', 'surface-list', 'surface-content', 'surface-detail', 'code-background']
const radii = ['radius-frame', 'radius-control', 'radius-card', 'radius-composer', 'radius-pill']
const typeRoles = [
  { label: 'UI · 大标题', group: 'ui', role: 'hero', weight: 600, leading: 'tight', sample: '为工作留出空间' },
  { label: 'UI · 标题', group: 'ui', role: 'title', weight: 600, leading: 'compact', sample: '我的工作空间' },
  { label: 'UI · 小节标题', group: 'ui', role: 'heading', weight: 600, leading: 'compact', sample: '项目与数字员工' },
  { label: 'UI · 正文', group: 'ui', role: 'body', weight: 400, leading: 'body', sample: '把注意力留给正在进行的工作。' },
  { label: 'UI · 说明', group: 'ui', role: 'caption', weight: 400, leading: 'body', sample: '已保存 · 今天 10:24' },
  { label: 'Content · 正文', group: 'content', role: 'body', weight: 400, leading: 'body', sample: '清晰的内容，稳定的阅读节奏。' },
  { label: 'Code · 正文', group: 'code', role: 'body', weight: 400, leading: 'body', sample: 'const workspace = "BOAI"' },
]
const tokenHref = (name: string) => `/foundations/tokens#token-${name}`
function token(name: string) { return content.inventory.tokens.find(row => row.name === `--${name}`)! }
function typeStyle(item: typeof typeRoles[number]): CSSProperties {
  return { fontFamily: `var(--font-${item.group}-family)`, fontSize: `var(--text-${item.group}-${item.role})`, fontWeight: item.weight, lineHeight: `var(--leading-${item.group}-${item.leading})` }
}
function Buttons() { return <div className="example-row"><Button>保存更改</Button><Button variant="secondary">取消</Button><Button disabled>不可用</Button></div> }
function Badges() { return <div className="example-row"><Badge>默认</Badge><Badge variant="secondary">进行中</Badge><Badge variant="outline">可选</Badge><Badge variant="destructive">失败</Badge></div> }
function ProjectCard() { return <Card size="sm" className="w-full max-w-sm"><CardHeader><CardTitle>我的工作空间</CardTitle><CardDescription>文档、任务与数字员工</CardDescription></CardHeader><CardContent><div className="example-row"><Badge variant="secondary">设计资料</Badge><Badge variant="outline">共享</Badge></div></CardContent></Card> }
function Navigation() { return <Tabs defaultValue="local"><TabsList aria-label="组件样张导航"><TabsTrigger value="local">本地</TabsTrigger><TabsTrigger value="favorites">收藏</TabsTrigger><TabsTrigger value="store">商城</TabsTrigger></TabsList><TabsContent value="local">本地资源</TabsContent><TabsContent value="favorites">收藏的资源</TabsContent><TabsContent value="store">资源商城</TabsContent></Tabs> }

export function ColorGallery() {
  const { resolvedTheme } = useTheme()
  return <div className="specimen-grid not-prose">{colors.filter(name => token(name)).map(name => {
    const row = token(name), value = resolvedTheme === 'dark' ? row.resolvedDark : row.resolvedLight
    return <a href={tokenHref(name)} className="specimen-item" key={name}><div className="specimen-color" style={{ background: value }} /><strong>{name}</strong><code>{value}</code></a>
  })}</div>
}
export function Overview() {
  const { resolvedTheme } = useTheme()
  return <div className="design-overview">
    <div className="overview-board not-prose">
      <div className="overview-column">{['primary', 'foreground', 'muted', 'background'].map(name => {
        const row = token(name), value = resolvedTheme === 'dark' ? row.resolvedDark : row.resolvedLight
        const foreground = name === 'primary' ? 'primary-foreground' : name === 'foreground' ? 'background' : 'foreground'
        return <a className="overview-color" href={tokenHref(name)} key={name} style={{ background: value, color: `var(--${foreground})` }}><strong>{name}</strong><code>{value}</code></a>
      })}</div>
      <div className="overview-column">{[typeRoles[0], typeRoles[3], typeRoles[6]].map(item => <a className="overview-type" href="/foundations/typography" key={item.group + item.role}><strong>{item.label}</strong><small>{item.group === 'code' ? 'SFMono / Menlo' : 'Geist'} · {item.weight} · {typography[`--text-${item.group}-${item.role}`]}</small><span aria-hidden="true" style={{ fontFamily: `var(--font-${item.group}-family)`, fontWeight: item.weight }}>Aa</span></a>)}</div>
      <div className="overview-column">{[['Button', <Buttons />], ['Card', <ProjectCard />], ['Badge', <Badges />]].map(([name, sample]) => <div className="overview-component" key={String(name)}><a href={`/components/${String(name).toLowerCase()}`}>{name}</a><div className="boai-specimen">{sample}</div></div>)}</div>
    </div>
    <Heading as="h2" id="colors">颜色 <span className="specimen-count">{colors.filter(name => token(name)).length}</span></Heading>
    <ColorGallery />
    <Heading as="h2" id="typography">排版</Heading>
    <div className="type-specimens not-prose">{typeRoles.map(item => <a href={tokenHref(`text-${item.group}-${item.role}`)} className="type-specimen" key={item.group + item.role}><div><strong>{item.label}</strong><small>{item.group === 'code' ? 'SFMono / Menlo' : 'Geist'} · {item.weight}</small><code>{typography[`--text-${item.group}-${item.role}`]} / {typography[`--leading-${item.group}-${item.leading}`]}</code></div><span style={typeStyle(item)}>{item.sample}</span></a>)}</div>
    <Heading as="h2" id="spacing">间距 <span className="specimen-count">Tailwind 标尺</span></Heading>
    <div className="specimen-grid not-prose">{[1, 2, 3, 4, 6, 8].map(size => <a className="specimen-item" key={size} href="/foundations/shape#spacing"><div className="specimen-stage"><span className="spacing-measure" style={{ width: `calc(var(--spacing) * ${size})` }} /></div><strong>gap-{size}</strong><code>{size * .25}rem</code></a>)}</div>
    <Heading as="h2" id="radius">圆角 <span className="specimen-count">{radii.length}</span></Heading>
    <div className="specimen-grid not-prose">{radii.map(name => <a className="specimen-item" href={tokenHref(name)} key={name}><div className="specimen-stage"><span className="radius-measure" style={{ borderTopLeftRadius: `var(--${name})` }} /></div><strong>{name.replace('radius-', '')}</strong><code>{token(name).light}</code></a>)}</div>
    <Heading as="h2" id="components">组件样张</Heading>
    <div className="overview-component-grid not-prose">{[
      { name: 'Button', path: 'button', description: '动作 · Primary / Secondary / Disabled', sample: <Buttons /> },
      { name: 'Card', path: 'card', description: '容器 · Soft 表面', sample: <ProjectCard /> },
      { name: 'Badge', path: 'badge', description: '状态 · Default / Secondary / Outline', sample: <Badges /> },
      { name: 'Tabs', path: 'navigation', description: '导航 · 切换内容', sample: <Navigation /> },
    ].map(item => <div className="specimen-item" key={item.name}><div className="component-stage boai-specimen">{item.sample}</div><a href={`/components/${item.path}`}><strong>{item.name} ↗</strong></a><small>{item.description}</small></div>)}</div>
    <Heading as="h2" id="explore">继续浏览</Heading>
    <Cards><DocCard title="设计 Token" href="/foundations/tokens" description="全部变量、工具类与明暗值" /><DocCard title="组件索引 ↗" href="/inventory.json" external description="完整原始索引：基础组件与页面组件" /><DocCard title="图标库" href="/icons" description="共享图标与调用方式" /><DocCard title="DESIGN.md ↗" href="/DESIGN.md" external description="供 Agent 阅读的项目设计规范" /></Cards>
  </div>
}
