/*
 * [INPUT]: Registered MDX, generated inventory and real BOAI examples.
 * [OUTPUT]: Standard Fumadocs pages, layer-filtered catalogs and visual project overview.
 * [POS]: Documentation assembly; project components appear only as specimens.
 * [PROTOCOL]: Update src/.folder.md when changing page composition.
 */
import { Accordions, Accordion } from 'fumadocs-ui/components/accordion'
import { SourceCatalog, IconCatalog } from './source-catalog'
import { mdxComponents } from './mdx-components'
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from 'fumadocs-ui/layouts/spacious/page'
import type { DesignPage as Page } from 'virtual:boai-design-content'
import { documents } from 'virtual:boai-design-content'
import { CodeSample, Preview } from './preview'
import { hasExample } from './examples'
import { TokenBrowser } from './token-browser'
import { ComponentReference } from './component-reference'
import { ComponentCatalog } from './component-catalog'
import { Overview, ColorGallery } from './overview'

function Foundations({ page }: { page: Page }) {
  const kind = page.example
  if (kind === 'colors') return <ColorGallery />
  if (kind === 'inventory') return <SourceCatalog layer={page.layer} sources={page.sources} />
  if (kind === 'icons') return <IconCatalog />
  if (kind === 'catalog') return <ComponentCatalog layer={page.layer} />
  if (kind === 'tokens') return <TokenBrowser />
  if (kind === 'surfaces') return <div className="surface-grid not-prose">{['shadow-input', 'shadow-control', 'shadow-card', 'shadow-popover'].map(name => <div className="surface-sample" key={name} style={{ boxShadow: `var(--${name})` }}><span>{name}</span><small>Soft 表面</small></div>)}</div>
  return null
}
export function DesignPage({ page }: { page: Page }) {
  const overview = page.slug === 'overview'
  const { default: MDX, toc } = documents[page.slug]
  return <DocsPage className="docs-page" full={overview || ['tokens', 'inventory', 'icons', 'catalog'].includes(page.example)} toc={overview ? [] : toc}>
    <title>{page.title} · BOAI Design</title>
    <meta name="description" content={page.description} />
    <DocsTitle>{page.title}</DocsTitle>
    <DocsDescription>{page.description}</DocsDescription>
    <DocsBody className="docs-prose">
      {overview ? <Overview /> : <>
        <Foundations page={page} />
        {hasExample(page.example) && <Preview name={page.example} label={page.title} />}
        <ComponentReference slug={page.slug} />
        <MDX components={mdxComponents} />
        {page.sources && page.example !== 'inventory' && <Accordions><Accordion title="维护源码与组合依赖"><SourceCatalog layer={page.layer} sources={page.sources} /></Accordion></Accordions>}
        {page.example === 'installation' && <CodeSample label="终端 · 仓库根目录" code="pnpm install --frozen-lockfile\npnpm dev:design" />}
      </>}
      <hr />
      <div className="flex flex-wrap gap-5 text-sm"><a href={`/${page.slug}.md`} target="_blank" rel="noreferrer">阅读 Markdown ↗</a><a href="/llms.txt" target="_blank" rel="noreferrer">Agent 文档 ↗</a></div>
    </DocsBody>
  </DocsPage>
}
