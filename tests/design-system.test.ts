/*
 * [OUTPUT]: Shared product compositions preserve page-layer ownership and real application consumers.
 * [OUTPUT]: 独立基础组件、原主题尺度与旧组合地址兼容合同。
 * [OUTPUT]: 项目主题变量、真实样例画廊与独立原文导出同步，保留默认文档组件。
 * [OUTPUT]: 同源分类、固定导航、组合依赖及 DESIGN.md/Agent/组件索引原文合同。
 * [OUTPUT]: 全量目录覆盖、Token闭包/循环/缺失引用与各公开出口一致性合同。
 * [INPUT]: 公共tokens、原应用兼容入口及公开设计目录。
 * [OUTPUT]: Node消费、同一实现、变量闭包及公开内容/Fumadocs编译入口白名单回归。
 * [POS]: 设计系统模块合同，CI执行；不替代桌面或浏览器验收。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新Header，并上浮检查所属目录.folder.md。
 */
import { expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { readFile, readdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { baseThemes, foundationCss, foundationVariables, themeTokens, typographyDefaults, typographyVariables, resolveTypography, tokenRows, tokenDocument, resolveTokenValue } from '@boai/tokens'
import { resolveTypography as hostTypography } from '../packages/shared/src/appearance/typography'
import { themeTokens as hostThemeTokens } from '../packages/shared/src/appearance'
import { searchPages } from '../apps/design-docs/src/search'
// @ts-expect-error Shared Node public-content generator has no declaration file.
import { readDesignContent, designPublicFiles, designContentPlugin } from '../scripts/design-content.mjs'

it.each([
  { label: 'default', args: [] },
  { label: 'development', args: ['--conditions=development'] }
])('tokens can load in Node with $label conditions and no DOM, React or Electron', ({ args }) => {
  const output = execFileSync(process.execPath, [...args, '--input-type=module', '-e', "const t = await import('@boai/tokens'); if (typeof window !== 'undefined') throw Error('unexpected DOM'); console.log(t.foundationVariables('dark')['--background'])"], { encoding: 'utf8' })
  expect(output.trim()).toBe(baseThemes.dark.background)
})

it('desktop compatibility entries expose the same pure resolvers', () => {
  expect(hostTypography).toBe(resolveTypography)
  expect(hostThemeTokens).toBe(themeTokens)
  const variables = typographyVariables({ ...typographyDefaults, ui: { ...typographyDefaults.ui, sizePx: 18 } })
  expect(variables['--text-ui-body']).toBe('18px')
  expect(variables['--text-content-body']).toBe('13px')
})

it.each(['light', 'dark'] as const)('standalone %s defaults contain every referenced variable', mode => {
  const values = foundationVariables(mode)
  expect(values['--foreground']).toBe(themeTokens(baseThemes[mode]).foreground)
  expect(values['--primary-foreground']).toBe(themeTokens(baseThemes[mode])['primary-foreground'])
  for (const value of Object.values(values)) for (const reference of value.matchAll(/var\((--[\w-]+)/g)) expect(values, reference[1]).toHaveProperty(reference[1])
})

it('foundation CSS only declares variables and independently resets nested light/dark defaults', () => {
  const css = foundationCss()
  expect(css).toContain('.light')
  expect(css).toContain('.dark')
  expect(css.match(/--shadow-control:/g)).toHaveLength(2)
  expect(css).not.toMatch(/(?:^|[;{])\s*(?:font-size|outline|background|margin|display)\s*:/m)
})

it('shared package source cannot import application aliases or escape to host source', async () => {
  for (const name of ['tokens', 'ui']) {
    const directory = resolve('packages', name, 'src')
    async function walk(path: string): Promise<void> {
      for (const entry of await readdir(path, { withFileTypes: true })) {
        const file = join(path, entry.name)
        if (entry.isDirectory()) await walk(file)
        else if (/\.tsx?$/.test(file)) {
          const source = await readFile(file, 'utf8')
          for (const match of source.matchAll(/(?:from|import)\s*['"]([^'"]+)['"]/g)) {
            expect(match[1], file).not.toMatch(/^@\/|^@shared|electron|boai-asset:/)
            if (match[1].startsWith('.')) expect(resolve(path, match[1]).startsWith(directory + '/'), file).toBe(true)
          }
        }
      }
    }
    await walk(directory)
  }
})

it('public Markdown and component indexes only contain registered pages', async () => {
  const content = await readDesignContent()
  const files = designPublicFiles(content)
  const catalog = JSON.parse(await readFile(resolve('ai-docs/design-system/catalog.json'), 'utf8'))
  expect(content.pages).toHaveLength(catalog.pages.length)
  const modules = (await readdir('apps/electron/src/renderer/components/ui')).filter(name => name.endsWith('.tsx')).map(name => '@boai/ui/' + name.slice(0, -4))
  for (const entry of modules) {
    if (entry === '@boai/ui/trace-waterfall') {
      expect(content.inventory.components.find((component: { source: string }) => component.source === 'apps/electron/src/renderer/components/ui/trace-waterfall.tsx')?.exports).toContain('TraceWaterfall')
    } else expect(content.components.some((component: { import: string }) => component.import === entry), entry).toBe(true)
  }
  expect(new Set(content.components.map((component: { import: string }) => component.import)).size).toBe(content.components.length)
  const publicModules = (await readdir('packages/ui/src/components')).filter(name => name.endsWith('.tsx')).map(name => '@boai/ui/' + name.slice(0, -4)).sort()
  expect(content.components.map((component: { import: string }) => component.import).sort()).toEqual(publicModules)
  for (const page of content.pages) {
    if (!['overview', 'installation', 'colors', 'type-scale', 'shape-scale', 'tokens', 'none', 'catalog', 'inventory', 'icons'].includes(page.example)) expect(await readFile(resolve('apps/design-docs/src/examples', page.example + '.tsx'), 'utf8')).toContain('export default')
  }
  expect(JSON.parse(files['tokens.json'])).toEqual({ ...tokenDocument(content.version), tokens: content.inventory.themeTokens })
  expect(files['foundation.css']).toBe(foundationCss())
  expect(files['DESIGN.md']).toBe((await readFile('ai-docs/design-system/DESIGN.md', 'utf8')).replace(/^<!--[\s\S]*?-->\s*/, ''))
  expect(files['design.md']).toBeUndefined()
  expect(content.pages.some((page: { slug: string }) => ['design', 'inventory'].includes(page.slug))).toBe(false)
  expect(files['llms.txt']).toContain('[组件索引](/inventory.json)')
  expect(files['inventory.md']).toContain('## 基础组件')
  expect(files['inventory.md']).toContain('## 页面组件')
  expect(files['llms.txt']).toContain('[DESIGN.md](/DESIGN.md)')
  for (const row of tokenRows()) expect(files['foundations/tokens.md']).toContain('`' + row.name + '`')
  expect(files['overview.md']).toContain('视觉样张')
  expect(files['overview.md']).not.toContain('[PROTOCOL]')
  expect(files['llms.txt']).not.toMatch(/ai-docs\/spec|AGENTS\.md|\.folder\.md/)
  const compiled = await designContentPlugin().load('\0virtual:boai-design-content')
  const imports = [...compiled.matchAll(/import \* as document\d+ from "([^"]+)"/g)].map(match => match[1])
  expect(imports.sort()).toEqual(content.pages.map((page: { file: string }) => resolve('ai-docs/design-system', page.file)).sort())
  expect(imports.some(path => /(?:^|\/)(?:spec(?:\/|$)|\.folder(?:\.|$)|AGENTS\.md$)/.test(path))).toBe(false)
  const components = JSON.parse(files['components.json']).components
  expect(components.every((component: { markdown: string }) => files[component.markdown.slice(1)])).toBe(true)
  expect(searchPages(content.pages, 'Button')[0].slug).toBe('components/button')
  expect(searchPages(content.pages, '   ')).toEqual([])
  expect(searchPages(content.pages, '不存在的组合字词')).toEqual([])
})

it('token directory resolves aliases, reports ownership and fails closed on missing or cyclic references', () => {
  const rows = tokenRows(), light = foundationVariables('light'), dark = foundationVariables('dark')
  expect(rows.map(row => row.name).sort()).toEqual(Object.keys(light).sort())
  expect(Object.keys(light).sort()).toEqual(Object.keys(dark).sort())
  for (const row of rows) {
    expect(row.light).toBe(light[row.name]); expect(row.dark).toBe(dark[row.name])
    expect(row.resolvedLight).not.toMatch(/var\(/); expect(row.resolvedDark).not.toMatch(/var\(/)
    expect(row.description.length).toBeGreaterThan(0)
  }
  expect(resolveTokenValue('--a', { '--a': 'var(--b)', '--b': '#123456' })).toBe('#123456')
  expect(() => resolveTokenValue('--a', { '--a': 'var(--missing)' })).toThrow('未定义Token')
  expect(() => resolveTokenValue('--a', { '--a': 'var(--b)', '--b': 'var(--a)' })).toThrow('Token引用循环')
})


it('catalog discovers product modules and resolves actual theme mappings without duplicate identities', async () => {
  const { inventory } = await readDesignContent()
  expect(inventory.components.find((c: { source: string }) => c.source === 'apps/electron/src/renderer/components/common/file-preview/header.tsx').preview).toBe('/patterns/headers')
  expect(inventory.components.find((c: { source: string }) => c.source === 'apps/electron/src/renderer/components/employee/profile-card.tsx').preview).toBe('/patterns/cards')
  for (const name of ['file-preview-header', 'contact-profile']) {
    const component = inventory.components.find((c: { source: string }) => c.source === `packages/ui/src/components/${name}.tsx`)
    expect(component.layer).toBe('页面组件')
    expect(component.usedBy.some((source: string) => source.startsWith('apps/electron/'))).toBe(true)
  }
  expect(new Set(inventory.components.map((c: { id: string }) => c.id)).size).toBe(inventory.components.length)
  expect(inventory.components.some((c: { source: string }) => c.source.includes('/pages/settings/'))).toBe(true)
  const button = inventory.components.find((c: { source: string }) => c.source === 'packages/ui/src/components/button.tsx')
  expect(button.exports).toContain('Button')
  expect(button.preview).toBe('/components/button#api-button')
  expect(button.usedBy).toContain('apps/electron/src/renderer/components/ui/button.tsx')
  expect(new Set(inventory.tokens.map((r: { name: string }) => r.name)).size).toBe(inventory.tokens.length)
  const primary = inventory.tokens.find((r: { name: string }) => r.name === '--primary')
  const alias = inventory.tokens.find((r: { name: string }) => r.name === '--color-primary')
  expect(alias.resolvedLight).toBe(primary.resolvedLight)
  expect(alias.resolvedDark).toBe(primary.resolvedDark)
  expect(primary.aliases).toContain('--color-primary')
  expect(primary.usage).toContain('bg-primary')
  const radius = inventory.tokens.find((r: { name: string }) => r.name === '--radius-card')
  expect(radius.light).toBe(radius.dark)
  expect(inventory.tokens.find((r: { name: string }) => r.name === '--spacing').usage).toContain('gap-4')
  expect(inventory.icons.find((i: { name: string }) => i.name === 'Copy').id).toBe('carbon:copy')
  expect(inventory.scoped.some((r: { scope: string }) => r.scope.includes('.'))).toBe(true)
})


it('every catalog icon has a real offline shape in the shared stylesheet', async () => {
  const { inventory } = await readDesignContent()
  const css = await readFile(resolve('packages/ui/src/icons.css'), 'utf8')
  for (const icon of inventory.icons) expect(css).toContain(`.${icon.className} { --boai-icon:url("data:image/svg+xml,`)
})


it('theme downloads and visible token rows exactly match the project global CSS', async () => {
  const content = await readDesignContent()
  const rows = content.inventory.themeTokens
  const light = foundationVariables('light'), dark = foundationVariables('dark')
  expect(rows.map((row: { name: string }) => row.name).sort()).toEqual(Object.keys(light).sort())
  for (const row of rows) {
    expect(row.light).toBe(light[row.name])
    expect(row.dark).toBe(dark[row.name])
    expect(row.resolvedLight).toBe(resolveTokenValue(row.name, light))
    expect(row.resolvedDark).toBe(resolveTokenValue(row.name, dark))
  }
  expect(rows.find((row: { name: string }) => row.name === '--primary').usage).toContain('bg-primary')
  expect(rows.some((row: { name: string }) => row.name === '--color-primary' || row.name === '--color-red-500')).toBe(false)
  const files = designPublicFiles(content)
  expect(files['foundations/tokens.md']).not.toContain('--color-red-500')
  expect(files['foundation.css']).toBe(foundationCss())
})


it('static design documents declare UTF-8, preserve Chinese and never fall back to HTML', async () => {
  // @ts-expect-error Node preview helper has no declaration file.
  const { serveDesignSite } = await import('../scripts/serve-design-site.mjs')
  const { mkdtemp, writeFile, rm } = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const directory = await mkdtemp(join(tmpdir(), 'boai-design-utf8-'))
  const text = '# BOAI 设计规范\n\n颜色、字体与组件。\n'
  await Promise.all(['llms.txt', 'DESIGN.md'].map(name => writeFile(join(directory, name), text)))
  const server = await serveDesignSite(directory, 0)
  try {
    const url = `http://127.0.0.1:${server.address().port}`
    for (const name of ['llms.txt', 'DESIGN.md']) {
      const response = await fetch(`${url}/${name}`)
      expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8')
      expect(await response.text()).toBe(text)
    }
    expect((await fetch(`${url}/missing.md`)).status).toBe(404)
    expect((await fetch(`${url}/%2e%2e%2fprivate.md`)).status).toBe(403)
    const head = await fetch(`${url}/DESIGN.md`, { method: 'HEAD' })
    expect(head.status).toBe(200)
    expect(await head.text()).toBe('')
  } finally {
    await new Promise<void>(accept => server.close(() => accept()))
    await rm(directory, { recursive: true, force: true })
  }
})


it('navigation, full inventory and exports share responsibility layers and real composition dependencies', async () => {
  const content = await readDesignContent()
  const files = designPublicFiles(content)
  expect(content.sections).toEqual(['开始', '设计基础', '基础组件', '页面组件'])
  for (const component of content.components) {
    expect(content.pages.find((page: { slug: string }) => page.slug === component.slug).section).toBe(component.layer)
  }
  const bySource = new Map<string, { id: string; layer: string; dependencies: { source: string; url: string; name: string }[] }>(content.inventory.components.map((item: { source: string }) => [item.source, item]))
  for (const name of ['button', 'tabs', 'card', 'scroll-area']) {
    expect(bySource.get(`packages/ui/src/components/${name}.tsx`)?.layer).toBe('基础组件')
    expect(bySource.get(`apps/electron/src/renderer/components/ui/${name}.tsx`)?.layer).toBe('基础组件')
  }
  expect(bySource.get('packages/ui/src/components/chat-composer.tsx')?.layer).toBe('页面组件')
  expect(bySource.get('apps/electron/src/renderer/components/common/detail-panel-header.tsx')?.layer).toBe('页面组件')
  const board = bySource.get('apps/electron/src/renderer/components/detail-panel/employee-task-board.tsx')!
  expect(board.layer).toBe('页面组件')
  const dependencies = board.dependencies.map(item => item.source)
  for (const name of ['card', 'scroll-area', 'kanban']) expect(dependencies).toContain(`packages/ui/src/components/${name}.tsx`)
  expect(dependencies).not.toContain('packages/ui/src/components/scroll-fade.tsx')
  expect(dependencies).not.toContain('apps/electron/src/renderer/pages/schedules/automation-history.tsx')
  const composer = bySource.get('packages/ui/src/components/chat-composer.tsx')!
  expect(composer.dependencies.some(item => item.url === '/components/button#api-button')).toBe(true)
  expect(composer.dependencies.some(item => item.source.endsWith('/card.tsx'))).toBe(false)
  const inventory = JSON.parse(files['inventory.json']).components
  expect(inventory).toEqual(content.inventory.components)
  for (const layer of ['基础组件', '页面组件']) expect(files['inventory-export.md']).toContain(`## ${layer}`)
  expect(files['inventory-export.md']).toContain('[Card、CardContent](/components/card#api-card)（基础组件）')
  expect(files['patterns/cards.md']).toContain('https://github.com/6owen/boai-agent/blob/main/apps/electron/src/renderer/components/detail-panel/employee-task-board.tsx')
  expect(files['components.md']).not.toContain('@boai/ui/chat-composer')
  expect(files['patterns.md']).toContain('@boai/ui/chat-composer')
  for (const item of content.inventory.components) for (const dependency of item.dependencies) {
    expect(bySource.has(dependency.source)).toBe(true)
    const path = dependency.url.split('#')[0]
    expect(content.pages.some((page: { path: string }) => page.path === path) || dependency.url === `https://github.com/6owen/boai-agent/blob/main/${dependency.source}`).toBe(true)
  }
})


it('legacy inventory route emits only a redirect to the raw JSON resource', async () => {
  const plugin = designContentPlugin()
  await plugin.load('\0virtual:boai-design-content')
  const emitted: { fileName: string; source: string }[] = []
  plugin.generateBundle.call({ emitFile: (file: { fileName: string; source: string }) => emitted.push(file) }, {}, { 'index.html': { type: 'asset', source: '<html>Fumadocs app</html>' } })
  const redirect = emitted.find(file => file.fileName === 'inventory/index.html')!.source
  expect(redirect).toContain('0;url=/inventory.json')
  expect(redirect).not.toContain('Fumadocs app')
  expect(JSON.parse(emitted.find(file => file.fileName === 'inventory.json')!.source).components.some((item: { layer: string }) => item.layer === '页面组件')).toBe(true)
})


it('basic components each have their own example and preserve legacy component deep links', async () => {
  const content = await readDesignContent()
  const pages = content.pages.filter((page: { section: string; example: string }) => page.section === '基础组件' && page.example !== 'catalog')
  expect(new Set(pages.map((page: { example: string }) => page.example)).size).toBe(pages.length)
  for (const name of ['badge', 'separator', 'tabs', 'breadcrumb', 'pagination', 'dialog', 'sheet', 'drawer']) {
    const item = content.components.find((item: { import: string }) => item.import === `@boai/ui/${name}`)
    expect(item.slug).toBe(`components/${name}`)
    expect(pages.find((page: { slug: string }) => page.slug === item.slug).example).toBe(name)
  }
  expect(await readFile('apps/design-docs/src/examples/badge.tsx', 'utf8')).not.toContain('Separator')
  for (const name of ['scroll-fade', 'select-field', 'popconfirm', 'kanban']) {
    expect(content.components.find((item: { import: string }) => item.import === `@boai/ui/${name}`).layer).toBe('页面组件')
  }
  const files = designPublicFiles(content)
  for (const [oldPath, destination] of Object.entries(content.redirects) as [string, string][]) {
    expect(content.pages.some((page: { path: string }) => page.path === destination)).toBe(true)
    expect(files[`${oldPath.slice(1)}.md`]).toBe(files[`${destination.slice(1)}.md`])
  }
})

it('foundation scale specimens can resolve every project size from the shared theme', async () => {
  const { inventory } = await readDesignContent()
  const tokens = new Map<string, { source: string; light: string }>(inventory.tokens.map((row: { name: string }) => [row.name, row]))
  for (const [prefix, sizes] of Object.entries({ text: ['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl'], radius: ['sm', 'md', 'lg', 'xl', '2xl', '3xl', '4xl'], shadow: ['xs', 'sm', 'md', 'lg', 'xl'] })) {
    for (const size of sizes) expect(tokens.get(`--${prefix}-${size}`)?.source).toBe('packages/ui/src/theme.css')
  }
  expect(tokens.get('--text-sm')?.light).toBe('var(--text-ui-body)')
  expect(tokens.get('--radius-md')?.light).toContain('--radius')
  expect(tokens.get('--shadow-lg')?.light).toBe('var(--shadow-popover)')
})
