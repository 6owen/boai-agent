/*
 * [OUTPUT]: 应用内浏览器的员工授权沿用内置插件启停。
 * [OUTPUT]: 2026-11-16暂时注释语音输入注册；保留协议与实现供后续开发，旧启用配置不授予能力。
 * [OUTPUT]: Default-disabled tldraw canvas contribution; activation does not grant document access.
 * [OUTPUT]: Agent Desktop作为电脑操作提供方默认启用，显式停用与员工权限保持。
 * [OUTPUT]: 独立AgentBrowser/BrowserViewer插件接入；上游工具、启停与运行回收保持独立。
 * [OUTPUT]: 2026-10-29 新增file-explorer贡献和boai.file-explorer内置清单。
 * [OUTPUT]: 2026-10-27 语音插件与显式执行额度的公共合同；不依赖可执行插件。
 * [OUTPUT]: 2026-10-19 网页检索仅发布 DeepSeek 内置贡献，其余供应商暂不进入插件目录。
 * [OUTPUT]: v1预览/主题兼容v2运行时清单；独立API候选、配置schema和声明式发现。
 * [INPUT]: 受审内置清单与两类类型化贡献。
 * [OUTPUT]: v1预览/主题兼容v2运行时声明；冻结且校验唯一身份/有限格式/颜色。
 * [POS]: 应用插件装配目录；不发现外部包，权限不由清单自报。
 * [PROTOCOL]: 变化同步Header及所属.folder.md。
 */
import { z } from 'zod'
import { DESKTOP_PLUGIN_ID } from './desktop-tools'
import { APPLICATION_BROWSER_PLUGIN_ID, browserPluginProviderSchema, browserPluginNames, browserPluginId } from './browser-tools'
import { searchProviderSchema, searchProviderPresets, searchPluginId } from '../domain/web-search'
import { runtimeContributionSchema } from './runtime-catalog'
import { APPLICATION_PLUGIN_API, type ApplicationPluginManifest } from './types'
import { themePluginContributions } from './theme-contributions'

const id = z.string().min(1).max(100).regex(/^[a-z0-9][a-z0-9.-]*$/)
const color = z.string().regex(/^#[0-9a-f]{6}$/i)
const theme = z.object({ id, name: z.string().min(1).max(100), mode: z.enum(['light', 'dark']), background: color, surface: color, foreground: color, muted: color, border: color, accent: color }).strict()
const contribution = z.discriminatedUnion('type', [
  z.object({ type: z.literal('canvas') }).strict(),
  runtimeContributionSchema,
  z.object({ type: z.literal('desktop-tools') }).strict(),
  z.object({ type: z.literal('application-browser') }).strict(),
  z.object({ type: z.literal('browser-tools'), provider: browserPluginProviderSchema }).strict(),
  z.object({ type: z.literal('file-explorer') }).strict(),
  z.object({ type: z.literal('voice-input') }).strict(),
  z.object({ type: z.literal('web-search'), provider: searchProviderSchema }).strict(),
  z.object({ type: z.literal('preview'), kinds: z.array(z.enum(['text', 'markdown', 'code', 'image', 'pdf', 'docx', 'xlsx', 'pptx'])).min(1).max(8), extensions: z.array(z.string().regex(/^[a-z0-9][a-z0-9_-]{0,31}$/)).min(1).max(100).optional() }).strict(),
  z.object({ type: z.literal('theme'), themes: z.array(theme).min(1).max(100) }).strict(),
])
const manifest = z.object({ id, defaultEnabled: z.boolean().optional(), name: z.string().min(1).max(100), description: z.string().max(500), version: z.string().regex(/^\d+\.\d+\.\d+$/), apiVersion: z.number().int().positive(), contributions: z.array(contribution).min(1).max(2) }).strict()

export function definePluginCatalog(input: readonly ApplicationPluginManifest[]): readonly ApplicationPluginManifest[] {
  const plugins = z.array(manifest).max(100).parse(input)
  const ids = new Set<string>(), themeIds = new Set(['boai-light', 'boai-dark'])
  for (const plugin of plugins) {
    if (ids.has(plugin.id)) throw new Error(`Duplicate plugin id: ${plugin.id}`)
    ids.add(plugin.id)
    if (plugin.apiVersion !== 2 && plugin.contributions.some(item => item.type === 'agent-runtime')) throw new Error('Runtime contributions require application API 2')
    const types = new Set<string>()
    for (const item of plugin.contributions) {
      if (types.has(item.type)) throw new Error(`Duplicate contribution type: ${plugin.id}/${item.type}`)
      types.add(item.type)
      if (item.type === 'theme') for (const value of item.themes) {
        if (themeIds.has(value.id)) throw new Error(`Duplicate theme id: ${value.id}`)
        themeIds.add(value.id); Object.freeze(value)
      }
      if (item.type === 'theme') Object.freeze(item.themes)
      else if (item.type === 'preview') { Object.freeze(item.kinds); if (item.extensions) Object.freeze(item.extensions) }
      Object.freeze(item)
    }
    Object.freeze(plugin.contributions); Object.freeze(plugin)
  }
  return Object.freeze(plugins)
}

export const FILE_EXPLORER_PLUGIN_ID = 'boai.file-explorer'
export const CANVAS_PLUGIN_ID = 'boai.canvas.tldraw'
export const applicationPlugins = definePluginCatalog([
  { id: CANVAS_PLUGIN_ID, name: '画板', description: '使用 tldraw 编辑、保存和导出画板，支持员工协作。', version: '0.1.0', apiVersion: APPLICATION_PLUGIN_API, defaultEnabled: false, contributions: [{ type: 'canvas' }] },
  { id: 'boai.preview.text', name: '文本预览', description: 'Markdown、代码和纯文本，支持选区修改。', version: '1.0.0', apiVersion: APPLICATION_PLUGIN_API, contributions: [{ type: 'preview', kinds: ['markdown', 'code', 'text'] }] },
  { id: 'boai.preview.image', name: '图片预览', description: '查看已核验的聊天图片。', version: '1.0.0', apiVersion: APPLICATION_PLUGIN_API, contributions: [{ type: 'preview', kinds: ['image'] }] },
  { id: 'boai.preview.pdf', name: 'PDF 预览', description: 'PDF 文档阅读、搜索和页面导航。', version: '1.0.0', apiVersion: APPLICATION_PLUGIN_API, contributions: [{ type: 'preview', kinds: ['pdf'] }] },
  { id: 'boai.preview.office', name: 'Office 预览', description: 'Word、Excel 和 PowerPoint 文档阅读。', version: '1.0.0', apiVersion: APPLICATION_PLUGIN_API, contributions: [{ type: 'preview', kinds: ['docx', 'xlsx', 'pptx'] }] },
  ...themePluginContributions,
  { id: DESKTOP_PLUGIN_ID, name: 'Agent Desktop', description: '使用社区 agent-desktop 读取和操作本机应用，默认通过辅助功能在后台操作。', version: '0.1.0', apiVersion: APPLICATION_PLUGIN_API, defaultEnabled: true, contributions: [{ type: 'desktop-tools' }] },
  { id: APPLICATION_BROWSER_PLUGIN_ID, name: 'BOAI 浏览器', description: '允许员工使用应用内浏览器和已有登录状态。关闭后仍可手动浏览。', version: '1.0.0', apiVersion: APPLICATION_PLUGIN_API, contributions: [{ type: 'application-browser' }] },
  ...browserPluginProviderSchema.options.map(provider => ({ id: browserPluginId(provider), name: browserPluginNames[provider], description: provider === 'agent-browser' ? '使用独立浏览器浏览网页、操作页面和截图。' : '通过 agent-browser 命令行操作独立浏览器。', version: '0.1.0', apiVersion: APPLICATION_PLUGIN_API, defaultEnabled: false, contributions: [{ type: 'browser-tools' as const, provider }] })),
  ...searchProviderPresets.map(provider => ({ id: searchPluginId(provider.id), name: provider.name + ' 网页检索', description: provider.description, version: '1.0.0', apiVersion: APPLICATION_PLUGIN_API, contributions: [{ type: 'web-search' as const, provider: provider.id }] })),
  { id: FILE_EXPLORER_PLUGIN_ID, name: '文件浏览器', description: '浏览员工工作区和授权目录，展开文件树并预览文件。', version: '0.1.0', apiVersion: APPLICATION_PLUGIN_API, contributions: [{ type: 'file-explorer' }] },
  // 暂缓开发：恢复语音输入时，与设置导航/页面入口一起重新启用。
  // { id: 'boai.voice-input', name: '语音输入', description: '录音转为当前输入框中的文字；支持本地识别和可选在线识别。', version: '0.1.0', apiVersion: APPLICATION_PLUGIN_API, defaultEnabled: false, contributions: [{ type: 'voice-input' }] },
])

export function previewManifest(id: string) {
  const plugin = applicationPlugins.find(value => value.id === id)
  const item = plugin?.contributions.find(value => value.type === 'preview')
  if (!plugin || !item || item.type !== 'preview') throw new Error(`Unknown preview contribution: ${id}`)
  return Object.freeze({ id: plugin.id, version: plugin.version, apiVersion: plugin.apiVersion, kinds: item.kinds, extensions: item.extensions })
}

export function themePluginId(themeId: string): string | undefined {
  return applicationPlugins.find(plugin => plugin.contributions.some(item => item.type === 'theme' && item.themes.some(theme => theme.id === themeId)))?.id
}
