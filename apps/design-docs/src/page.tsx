/*
 * [OUTPUT]: Spacious 页面容器承载组件、Token 目录与官方代码高亮。
 * [OUTPUT]: 页面按示例目录直接装配 Preview。
 * [OUTPUT]: 展示实际共享设置Card、全量组件/API、Token目录及BOAI MDX表格/分割适配。
 * [INPUT]: 白名单Fumadocs编译文档、共享组件和真实交互示例。
 * [OUTPUT]: 直接展示标题/说明与Fumadocs正文、目录和BOAI预览，移除重复父类别及版本标记。
 * [POS]: 设计站内容层；公开Markdown由Fumadocs MDX构建期编译。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新Header，并上浮检查所属目录.folder.md。
 */
import { SourceCatalog, IconCatalog } from './source-catalog'
import { mdxComponents } from './mdx-components'
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from 'fumadocs-ui/layouts/spacious/page'
import { Badge, Button, Card, CardDescription, CardHeader, CardTitle, Separator } from '@boai/ui'
import type { DesignPage as Page } from 'virtual:boai-design-content'
import { documents } from 'virtual:boai-design-content'
import { CodeSample, Preview } from './preview'
import { hasExample } from './examples'
import { TokenBrowser } from './token-browser'
import { ComponentReference } from './component-reference'
import { ComponentCatalog } from './component-catalog'

const swatches = ['background', 'card', 'foreground', 'muted-foreground', 'primary', 'border', 'destructive', 'success']

function Foundations({ kind }: { kind: string }) {
  if (kind === 'colors') return <div className="color-grid">{swatches.map(name => <Card size="sm" key={name}><div className="color-swatch" style={{ background: `var(--${name})` }} /><CardHeader><CardTitle>{name}</CardTitle><CardDescription>{`var(--${name})`}</CardDescription></CardHeader></Card>)}</div>
  if (kind === 'inventory') return <SourceCatalog />
  if (kind === 'icons') return <IconCatalog />
  if (kind === 'catalog') return <ComponentCatalog />
  if (kind === 'tokens') return <TokenBrowser />
  if (kind === 'surfaces') return <div className="surface-grid">{['shadow-input', 'shadow-control', 'shadow-card', 'shadow-popover'].map(name => <div className="surface-sample" key={name} style={{ boxShadow: `var(--${name})` }}><span>{name}</span><small>Soft 表面</small></div>)}</div>
  return null
}

function Overview() {
  return <>
    <div className="overview-next"><a href="/components">共享组件</a><a href="/inventory">全部源码组件与布局</a><a href="/foundations/tokens">设计 Token 总表</a><a href="/icons">图标库</a><a href="/design">DESIGN.md</a></div>
    <div className="color-grid">{swatches.slice(0, 4).map(name => <a href={`/foundations/tokens#token-${name}`} key={name}><div className="color-swatch" style={{ background: `var(--${name})` }} /><code>--{name}</code></a>)}</div>
    <p style={{ fontFamily: 'var(--font-ui-family)' }}>Geist · UI 字体　Aa 中文 0123 <a href="/foundations/typography">字体与字号 →</a></p>
    <Preview name="settings" label="项目设置" />
    <div className="overview-principles">{[
      ['01', '熟悉的表面', '中性色、细边缘与轻高光。控件有质感，内容有呼吸。'],
      ['02', '一致的细节', '字体、圆角、阴影和状态共享定义，修改发生在同一个地方。'],
      ['03', '就近的反馈', '动作和状态留在用户操作的位置，异步内容沿稳定结构加载。'],
    ].map(([number, title, description]) => <Card key={number} size="sm"><CardHeader><span className="principle-number">{number}</span><CardTitle>{title}</CardTitle><CardDescription>{description}</CardDescription></CardHeader></Card>)}</div>
    <div className="overview-next"><a href="/components/button"><span>组件</span><strong>从一个按钮开始 ↗</strong></a><a href="/foundations/typography"><span>设计基础</span><strong>同一套排版语言 ↗</strong></a></div>
  </>
}

export function DesignPage({ page }: { page: Page }) {
  const overview = page.slug === 'overview'
  const { default: MDX, toc } = documents[page.slug]
  return <DocsPage className="docs-page" data-overview={overview} full={overview || ['tokens', 'inventory', 'icons'].includes(page.example)} toc={toc}>
    <title>{page.title} · BOAI Design</title>
    <meta name="description" content={page.description} />
    <header className="page-heading"><DocsTitle>{overview ? <>为专注而设计。<br /><span>让工作界面安静一点。</span></> : page.title}</DocsTitle><DocsDescription>{page.description}</DocsDescription>
      {overview && <div className="page-actions"><Button render={<a href="/getting-started" />}>开始使用 <span aria-hidden="true">↗</span></Button><Button variant="secondary" render={<a href="/components/button" />}>浏览组件</Button></div>}
    </header>
    {overview && <Overview />}
    <Foundations kind={page.example} />
    {hasExample(page.example) && <Preview name={page.example} label={page.title} />}
    <ComponentReference slug={page.slug} />
    <DocsBody className="docs-prose"><MDX components={mdxComponents} /></DocsBody>
    {page.example === 'installation' && <CodeSample label="终端 · 仓库根目录" code="pnpm install --frozen-lockfile\npnpm dev:design" />}
    <Separator />
    <div className="page-bottom-links"><a href={`/${page.slug}.md`}>阅读 Markdown ↗</a><a href="/llms.txt">Agent 文档索引 ↗</a></div>
  </DocsPage>
}
