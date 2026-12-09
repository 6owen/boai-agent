/*
 * [OUTPUT]: 项目主题变量、真实样例画廊与独立原文导出同步，保留默认文档组件。
 * [INPUT]: Product TSX modules, shared icon exports, foundation tokens and theme CSS.
 * [OUTPUT]: Responsibility layers, symbol-resolved composition dependencies, source usage, direct component links, icons and tokens.
 * [POS]: Build-time design catalog discovery; never imports desktop components or runtime data.
 * [PROTOCOL]: Update this header and scripts/.folder.md when discovery changes.
 */
import { readFile, readdir } from 'node:fs/promises'
import { resolve, dirname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { parse } from '@babel/parser'
const require = createRequire(import.meta.resolve('vite'))
const postcss = require('postcss')
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const roots = ['packages/ui/src', 'packages/file-explorer-plugin/src', 'packages/canvas-plugin/src', 'apps/electron/src/renderer']
async function filesBelow(path) {
  const entries = await readdir(resolve(root, path), { withFileTypes: true })
  return (await Promise.all(entries.sort((a, b) => a.name.localeCompare(b.name)).map(entry => entry.isDirectory() ? filesBelow(`${path}/${entry.name}`) : `${path}/${entry.name}`))).flat()
}
function exportsOf(ast) {
  const values = [], types = []
  for (const node of ast.program.body) {
    if (node.type === 'ExportDefaultDeclaration') values.push(node.declaration.id?.name ?? 'default')
    if (node.type !== 'ExportNamedDeclaration') continue
    const d = node.declaration
    if (d?.id?.name) (/^TS/.test(d.type) ? types : values).push(d.id.name)
    if (d?.declarations) for (const item of d.declarations) if (item.id.type === 'Identifier') values.push(item.id.name)
    for (const item of node.specifiers ?? []) (node.exportKind === 'type' || item.exportKind === 'type' ? types : values).push(item.exported.name ?? item.exported.value)
  }
  return { exports: [...new Set(values)], types: [...new Set(types)] }
}
function usage(name) {
  name = name.replace(/--(?:line-height|letter-spacing|font-weight)$/, '')
  const groups = [['--color-', ['bg-', 'text-', 'border-']], ['--text-', ['text-']], ['--font-weight-', ['font-']], ['--font-', ['font-']], ['--radius-', ['rounded-']], ['--shadow-', ['shadow-']], ['--leading-', ['leading-']], ['--tracking-', ['tracking-']], ['--animate-', ['animate-']], ['--ease-', ['ease-']], ['--blur-', ['blur-']], ['--container-', ['max-w-']], ['--aspect-', ['aspect-']], ['--perspective-', ['perspective-']], ['--inset-shadow-', ['inset-shadow-']], ['--drop-shadow-', ['drop-shadow-']], ['--breakpoint-', ['responsive:']]]
  if (name === '--spacing') return ['p-4', 'm-4', 'gap-4', 'w-4', 'h-4']
  const match = groups.find(([prefix]) => name.startsWith(prefix))
  return match ? match[1].map(prefix => prefix === 'responsive:' ? `${name.slice(match[0].length)}:*` : prefix + name.slice(match[0].length)) : [`var(${name})`]
}
export async function readDesignInventory(tokenModule, catalog) {
  const paths = (await Promise.all(roots.map(filesBelow))).flat()
  const modules = await Promise.all(paths.filter(path => /\.tsx?$/.test(path)).map(async source => {
    const text = await readFile(resolve(root, source), 'utf8')
    const ast = parse(text, { sourceType: 'module', plugins: ['typescript', 'jsx'] })
    return { source, text, ast, ...exportsOf(ast) }
  }))
  const sources = new Set(modules.map(item => item.source))
  function target(source, specifier) {
    let path = specifier.startsWith('.') ? relative(root, resolve(root, dirname(source), specifier)) : specifier.startsWith('@/') ? `apps/electron/src/renderer/${specifier.slice(2)}` : specifier.startsWith('@boai/ui/') ? `packages/ui/src/${specifier === '@boai/ui/icons' ? 'icons' : `components/${specifier.slice(9)}`}` : specifier === '@boai/ui' ? 'packages/ui/src/index' : ''
    return [path, `${path}.tsx`, `${path}.ts`, `${path}/index.tsx`, `${path}/index.ts`].find(item => sources.has(item))
  }
  const bySource = new Map(modules.map(item => [item.source, item]))
  function expandExports(item, seen = new Set()) {
    if (seen.has(item.source)) return
    seen.add(item.source)
    for (const statement of item.ast.program.body) {
      if (statement.type !== 'ExportAllDeclaration' || statement.exportKind === 'type') continue
      const exported = bySource.get(target(item.source, statement.source.value))
      if (!exported) continue
      expandExports(exported, seen)
      item.exports.push(...exported.exports.filter(name => name !== 'default'))
      item.types.push(...exported.types)
    }
    item.exports = [...new Set(item.exports)]; item.types = [...new Set(item.types)]
  }
  for (const item of modules) expandExports(item)
  const registeredBySource = new Map(catalog.components.map(item => [item.source, item]))
  // Follow only the requested symbol through barrels and compatibility re-exports.
  function symbolSources(source, name, seen = new Set()) {
    const key = `${source}:${name}`
    if (seen.has(key)) return []
    seen.add(key)
    const item = bySource.get(source)
    if (!item) return []
    if (registeredBySource.has(source)) return item.exports.includes(name) || name === '*' ? [source] : []
    const resolved = []
    for (const statement of item.ast.program.body) {
      if (!statement.source || statement.exportKind === 'type') continue
      const to = target(source, statement.source.value)
      if (!to) continue
      if (statement.type === 'ExportAllDeclaration') resolved.push(...symbolSources(to, name, new Set(seen)))
      if (statement.type === 'ExportNamedDeclaration') for (const specifier of statement.specifiers) {
        if (specifier.exportKind !== 'type' && (name === '*' || (specifier.exported.name ?? specifier.exported.value) === name)) {
          resolved.push(...symbolSources(to, specifier.local?.name ?? '*', new Set(seen)))
        }
      }
    }
    return resolved.length ? [...new Set(resolved)] : item.exports.includes(name) || name === '*' || name === 'default' ? [source] : []
  }
  const usedBy = new Map()
  for (const item of modules) for (const statement of item.ast.program.body) {
    if (statement.type !== 'ImportDeclaration' && statement.type !== 'ExportNamedDeclaration' && statement.type !== 'ExportAllDeclaration') continue
    if (!statement.source) continue
    const to = target(item.source, statement.source.value)
    if (to) usedBy.set(to, [...(usedBy.get(to) ?? []), item.source])
  }
  const components = modules.filter(item => item.source.endsWith('.tsx') && item.exports.length).map(item => {
    const registered = catalog.components.find(c => c.source === item.source || item.source === `apps/electron/src/renderer/components/ui/${c.import.split('/').pop()}.tsx`)
    const previewPage = catalog.pages.find(page => page.previewSources?.includes(item.source))
    const shared = item.source.startsWith('packages/ui/')
    return { id: item.source.replace(/[^\w-]/g, '-'), source: item.source, exports: item.exports, types: item.types,
      layer: registered?.layer ?? '页面组件',
      name: registered?.name ?? (item.exports.filter(name => /^[A-Z]/.test(name)).join('、') || item.exports.join('、')),
      purpose: item.text.match(/\[POS\]:\s*([^\r\n]+)/)?.[1] ?? '项目组件模块',
      import: registered && shared ? registered.import : item.source.startsWith('apps/electron/src/renderer/') ? '@/' + item.source.slice('apps/electron/src/renderer/'.length).replace(/\.tsx$/, '') : item.source,
      kind: shared ? '共享 UI' : item.source.includes('/pages/') ? '页面与页面组件' : item.source.includes('/components/ui/') ? '兼容入口' : '应用组件与布局',
      usedBy: [...new Set(usedBy.get(item.source) ?? [])].sort(), preview: registered ? `/${registered.slug}#api-${registered.import.split('/').pop()}` : previewPage ? `/${previewPage.slug}` : null }
  })
  const indexed = new Map(components.map(item => [item.source, item]))
  for (const component of components) {
    const dependencies = new Map()
    for (const statement of bySource.get(component.source).ast.program.body) {
      if (statement.type !== 'ImportDeclaration' || statement.importKind === 'type') continue
      const to = target(component.source, statement.source.value)
      if (!to) continue
      for (const specifier of statement.specifiers.filter(item => item.importKind !== 'type')) {
        const name = specifier.type === 'ImportSpecifier' ? specifier.imported.name ?? specifier.imported.value : specifier.type === 'ImportDefaultSpecifier' ? 'default' : '*'
        if (name !== '*' && !/^[A-Z]/.test(name === 'default' ? specifier.local.name : name)) continue
        for (const source of symbolSources(to, name)) {
          const dependency = indexed.get(source)
          if (!dependency || source === component.source) continue
          const names = new Set([...(dependencies.get(source)?.exports ?? []), name === 'default' ? specifier.local.name : name])
          dependencies.set(source, { source, name: [...names].join('、'), exports: [...names], layer: dependency.layer, url: dependency.preview ?? `https://github.com/6owen/boai-agent/blob/main/${dependency.source}` })
        }
      }
    }
    component.dependencies = [...dependencies.values()].sort((a, b) => a.source.localeCompare(b.source))
  }
  const iconSource = modules.find(item => item.source === 'packages/ui/src/icons.tsx')
  const classMap = Object.fromEntries([...iconSource.text.matchAll(/(\w+):\s*'(i-[\w-]+)'/g)].map(match => [match[1], match[2]]))
  const icons = [...iconSource.text.matchAll(/export const (\w+) = (?:component|uiComponent)\('(\w+)'\)/g)].map(([, name, key]) => ({ name, className: classMap[key], id: classMap[key].replace(/^i-/, '').replace('-', ':'), code: `import { ${name} } from '@boai/ui/icons'\n<${name} />` }))
  const foundation = tokenModule.tokenRows().map(row => ({ ...row, source: `packages/tokens/src/${row.source}`, scope: '项目语义', usage: [`var(${row.name})`], aliases: [] }))
  const rows = new Map(foundation.map(row => [row.name, row]))
  const themeFiles = [['node_modules/tailwindcss/theme.css', 'Tailwind 标尺'], ['packages/ui/src/theme.css', 'Tailwind 映射'], ['packages/ui/src/utilities.css', '共享工具类']]
  for (const [source, scope] of themeFiles) {
    const css = postcss.parse(await readFile(resolve(root, source), 'utf8'))
    css.walkDecls(/^--/, d => {
      if (d.parent.type !== 'atrule' || d.parent.name !== 'theme') return
      const previous = rows.get(d.prop)
      rows.set(d.prop, { name: d.prop, group: d.prop.startsWith('--color-') ? 'color' : /--(text|font|leading|tracking)-/.test(d.prop) ? 'typography' : d.prop.startsWith('--radius-') ? 'radius' : 'alias', type: d.prop.startsWith('--color-') ? 'color' : d.prop.startsWith('--radius-') ? 'radius' : 'expression', description: scope, source, scope, light: d.value, dark: d.value, usage: usage(d.prop), aliases: [], references: [...d.value.matchAll(/var\((--[\w-]+)/g)].map(m => m[1]), ...(previous ? { description: previous.description, group: previous.group } : {}) })
    })
  }
  const values = mode => Object.fromEntries([...rows].map(([key, row]) => [key, row[mode]]))
  function resolved(value, map, seen = []) { return value.replace(/var\((--[\w-]+)\)/g, (original, key) => seen.includes(key) || !map[key] ? original : resolved(map[key], map, [...seen, key])) }
  for (const row of rows.values()) {
    row.resolvedLight = resolved(row.light, values('light'), [row.name]); row.resolvedDark = resolved(row.dark, values('dark'), [row.name])
    for (const ref of row.references) if (rows.has(ref) && row.scope !== '项目语义') { rows.get(ref).aliases.push(row.name); rows.get(ref).usage.push(...row.usage) }
  }
  const scoped = []
  for (const source of paths.filter(path => path.endsWith('.css'))) {
    const css = postcss.parse(await readFile(resolve(root, source), 'utf8'))
    css.walkDecls(/^--/, d => {
      if (d.parent.type === 'atrule' && d.parent.name === 'theme') return
      const parents = []; for (let p = d.parent; p && p.type !== 'root'; p = p.parent) parents.unshift(p.selector ?? `@${p.name} ${p.params}`)
      scoped.push({ name: d.prop, value: d.value, scope: parents.join(' → '), source, line: d.source.start.line })
    })
  }
  // The theme table follows the generated global CSS, not Tailwind's complete palette.
  const themeTokens = tokenModule.tokenRows().map(row => ({ ...row, source: `packages/tokens/src/${row.source}`, scope: '项目语义', usage: [...new Set(rows.get(row.name)?.usage ?? [`var(${row.name})`])], aliases: rows.get(row.name)?.aliases ?? [] }))
  return { components, icons, themeTokens, tokens: [...rows.values()].map(row => ({ ...row, usage: [...new Set(row.usage)] })), scoped }
}
