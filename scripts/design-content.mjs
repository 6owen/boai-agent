/*
 * [OUTPUT]: 独立组件页及旧组合路由兼容，公开页面和原文保持同源。
 * [OUTPUT]: 项目主题变量、真实样例画廊与独立原文导出同步，保留默认文档组件。
 * [OUTPUT]: 同源职责分类生成侧栏、完整原始组件索引外链、组合依赖与 Agent 出口。
 * [OUTPUT]: 独立 DESIGN.md 原文与 Agent 索引，不作为文档页面渲染；旧路由重定向。
 * [INPUT]: ai-docs/design-system/catalog.json登记的公开Markdown。
 * [OUTPUT]: 白名单Fumadocs文档导入、同源搜索数据、Markdown及Agent索引。
 * [POS]: 设计站Vite插件与公开内容生成器。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新Header，并上浮检查所属目录.folder.md。
 */
import { readFile, stat } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { readDesignInventory } from './design-inventory.mjs'

const directory = fileURLToPath(new URL('../ai-docs/design-system/', import.meta.url))
const virtualId = 'virtual:boai-design-content'
const tokenSource = fileURLToPath(new URL('../packages/tokens/src/', import.meta.url))
const tokenEntry = fileURLToPath(new URL('../packages/tokens/dist/index.js', import.meta.url))

function componentMarkdown(items) {
  return ['基础组件', '页面组件'].map(layer => `\n## ${layer}\n\n` + items.filter(item => item.layer === layer).map(item => `### ${item.name}\n\n- [条目](${item.preview ?? `https://github.com/6owen/boai-agent/blob/main/${item.source}`}) · ${item.preview ? `[预览与用法](${item.preview})` : '已索引，未提供独立预览'}\n- 用途：${item.purpose}\n- 导入：\`${item.import}\`\n- 源码：\`${item.source}\`\n- 组合依赖：${item.dependencies.map(dependency => `[${dependency.name}](${dependency.url})（${dependency.layer}）`).join('、') || '未发现目录内静态值依赖'}\n- 直接使用：${item.usedBy.map(source => `\`${source}\``).join('、') || '未发现静态直接导入'}\n`).join('\n')).join('\n')
}

function inventoryTokenMarkdown(rows) {
  return '\n## 项目主题变量\n\n| CSS 变量 | 用途 / 来源分类 | Tailwind 工具类或 CSS 用法 | 浅色 | 深色 |\n| --- | --- | --- | --- | --- |\n' + rows.map(row => `| \`${row.name}\` | ${row.description} · ${row.scope} | ${row.usage.map(value => '\`' + value + '\`').join(', ')} | \`${row.light}\` | \`${row.dark}\` |`).join('\n') + '\n'
}

export async function readDesignContent() {
  const tokenModule = await import(`${pathToFileURL(tokenEntry).href}?version=${(await stat(tokenEntry)).mtimeMs}`)
  const catalog = JSON.parse(await readFile(resolve(directory, 'catalog.json'), 'utf8'))
  const layers = ['基础组件', '页面组件']
  for (const component of catalog.components) {
    if (!layers.includes(component.layer)) throw new Error(`Component has no responsibility layer: ${component.name}`)
    if (catalog.pages.find(page => page.slug === component.slug)?.section !== component.layer) throw new Error(`Component page has a different layer: ${component.name}`)
  }
  const inventory = await readDesignInventory(tokenModule, catalog)
  const inventoryIntro = (await readFile(resolve(directory, 'inventory.md'), 'utf8')).replace(/^<!--[\s\S]*?-->\s*/, '')
  const design = (await readFile(resolve(directory, 'DESIGN.md'), 'utf8')).replace(/^<!--[\s\S]*?-->\s*/, '')
  const slugs = new Set()
  const pages = await Promise.all(catalog.pages.map(async page => {
    if (!/^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(page.slug) || slugs.has(page.slug)) throw new Error(`Invalid or duplicate design page: ${page.slug}`)
    slugs.add(page.slug)
    if (page.file !== 'DESIGN.md' && !/^[a-z0-9-]+\.md$/.test(page.file)) throw new Error(`Invalid design content file: ${page.file}`)
    const source = await readFile(resolve(directory, page.file), 'utf8')
    let body = source.replace(/^<!--[\s\S]*?-->\s*/, '') + (page.slug === 'foundations/tokens' ? inventoryTokenMarkdown(inventory.themeTokens) : '')
    if (!catalog.sections.includes(page.section)) throw new Error(`Unknown design section: ${page.section}`)
    for (const source of [...(page.sources ?? []), ...(page.previewSources ?? [])]) if (!inventory.components.some(item => item.source === source)) throw new Error(`Missing composition source: ${source}`)
    if (page.example === 'inventory' || page.sources || page.slug === 'patterns') body += componentMarkdown(inventory.components.filter(item => (!page.layer || item.layer === page.layer) && (!page.sources || page.sources.includes(item.source))))
    if (page.slug === 'icons') body += '\n' + inventory.icons.map(item => `- ${item.name}: ${item.id}`).join('\n')
    if (page.slug === 'components') body += '\n' + catalog.components.filter(component => component.layer === page.layer).map(component => `- [${component.name}](/${component.slug}#api-${component.import.split('/').pop()}): ${component.import} — ${component.exports.join(', ')}`).join('\n') + '\n'
    return { ...page, body, path: page.slug === 'overview' ? '/' : `/${page.slug}` }
  }))
  for (const component of catalog.components) {
    if (!slugs.has(component.slug)) throw new Error(`Component has no design page: ${component.name}`)
  }
  return { redirects: catalog.redirects ?? {}, sections: catalog.sections, version: catalog.version, components: catalog.components, pages, inventory, inventoryIntro, design, generated: { tokens: JSON.stringify({ ...tokenModule.tokenDocument(catalog.version), tokens: inventory.themeTokens }, null, 2) + '\n', css: tokenModule.foundationCss() } }
}

export function designPublicFiles(content) {
  const files = Object.fromEntries(content.pages.map(page => [`${page.slug}.md`, page.body]))
  for (const [oldPath, destination] of Object.entries(content.redirects)) files[oldPath.slice(1) + '.md'] = files[destination.slice(1) + '.md']
  files['DESIGN.md'] = content.design
  files['inventory.md'] = content.inventoryIntro + componentMarkdown(content.inventory.components)
  files['inventory.json'] = JSON.stringify(content.inventory, null, 2) + '\n'
  files['inventory-export.md'] = '# BOAI 组件与 CSS Token 清单\n\n' + componentMarkdown(content.inventory.components) + '\n\n## CSS Token\n\n| CSS 变量 | 用法 | 浅色 | 深色 | 来源 |\n| --- | --- | --- | --- | --- |\n' + content.inventory.tokens.map(row => `| ${row.name} | ${row.usage.join(', ')} | ${row.light} | ${row.dark} | ${row.source} |`).join('\n') + '\n'
  files['tokens.json'] = content.generated.tokens
  files['foundation.css'] = content.generated.css
  files['llms.txt'] = '# BOAI Design\n\n- [DESIGN.md](/DESIGN.md): 项目视觉与交互规范，供 Agent 阅读。\n- [组件索引](/inventory.json): 基础组件与页面组件的完整原始 JSON。\n- [组件索引原文](/inventory.md): 可直接阅读的 UTF-8 Markdown。\n' + content.pages.map(page => `- [${page.title}](/${page.slug}.md): ${page.description}`).join('\n') + '\n'
  files['llms-full.txt'] = content.design + '\n\n' + content.pages.map(page => `# ${page.title}\n\n${page.body}`).join('\n\n')
  files['components.json'] = JSON.stringify({ version: content.version, components: content.components.map(component => ({ ...component, url: `/${component.slug}`, markdown: `/${component.slug}.md` })) }, null, 2) + '\n'
  return files
}

export function designContentPlugin() {
  let content
  const reload = async () => { content = await readDesignContent() }
  return {
    name: 'boai-public-design-content',
    enforce: 'post',
    async buildStart() {
      await reload()
      this.addWatchFile(resolve(directory, 'catalog.json'))
      this.addWatchFile(resolve(directory, 'DESIGN.md'))
      this.addWatchFile(resolve(directory, 'inventory.md'))
      for (const item of content.inventory.components) this.addWatchFile(resolve(directory, '../../', item.source))
      for (const page of content.pages) this.addWatchFile(resolve(directory, page.file))
    },
    resolveId(id) { if (id === virtualId) return '\0' + virtualId },
    async load(id) {
      if (id === '\0' + virtualId) {
        await reload()
        const imports = content.pages.map((page, index) => `import * as document${index} from ${JSON.stringify(resolve(directory, page.file))};`)
        const documents = content.pages.map((page, index) => `${JSON.stringify(page.slug)}: document${index}`)
        return `${imports.join('\n')}\nexport const documents = {${documents.join(',')}};\nexport default ${JSON.stringify({ redirects: content.redirects, sections: content.sections, version: content.version, components: content.components, pages: content.pages, inventory: content.inventory })}`
      }
    },
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        try {
          const key = new URL(request.url ?? '/', 'http://localhost').pathname.slice(1)
          if (!key.endsWith('.md') && !['llms.txt', 'llms-full.txt', 'components.json', 'inventory.json', 'tokens.json', 'foundation.css'].includes(key)) return next()
          await reload()
          const body = designPublicFiles(content)[key]
          if (body === undefined) return next()
          response.setHeader('Content-Type', key.endsWith('.json') ? 'application/json; charset=utf-8' : key.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/plain; charset=utf-8')
          response.end(body)
        } catch (error) { next(error) }
      })
    },
    async handleHotUpdate(context) {
      if (/\/(?:packages\/(?:ui|tokens|file-explorer-plugin|canvas-plugin)\/src|apps\/electron\/src\/renderer)\/.*\.(?:tsx?|css)$/.test(context.file) || (context.file.startsWith(directory) && /\.(md|json)$/.test(context.file)) || (context.file.startsWith(tokenSource) && context.file.endsWith('.ts'))) {
        await reload()
        const module = context.server.moduleGraph.getModuleById('\0' + virtualId)
        if (module) context.server.moduleGraph.invalidateModule(module)
        context.server.ws.send({ type: 'full-reload' })
        return []
      }
    },
    generateBundle(_options, bundle) {
      for (const [fileName, source] of Object.entries(designPublicFiles(content))) this.emitFile({ type: 'asset', fileName, source })
      const index = bundle['index.html']
      if (!index || index.type !== 'asset') throw new Error('Design site build did not produce index.html')
      this.emitFile({ type: 'asset', fileName: 'preview/index.html', source: index.source })
      this.emitFile({ type: 'asset', fileName: 'design/index.html', source: '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/DESIGN.md"><title>DESIGN.md</title><a href="/DESIGN.md">打开 DESIGN.md</a></html>' })
      this.emitFile({ type: 'asset', fileName: 'inventory/index.html', source: '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/inventory.json"><title>组件索引</title><a href="/inventory.json">打开原始组件索引</a></html>' })
      for (const path of Object.keys(content.redirects)) this.emitFile({ type: 'asset', fileName: `${path.slice(1)}/index.html`, source: index.source })
      for (const page of content.pages.filter(page => page.path !== '/')) {
        this.emitFile({ type: 'asset', fileName: `${page.slug}/index.html`, source: index.source })
      }
    },
  }
}
