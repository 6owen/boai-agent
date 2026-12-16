/*
 * [OUTPUT]: 检索设置拥有浏览器授权、可选工具与检索连接状态。
 * [OUTPUT]: 全局和员工检索选项共用服务可用性与浏览器停用标记。
 * [OUTPUT]: 网页检索草稿测试只接收当前提供方与密钥，不包含保存身份或启停修改。
 * [INPUT]: Built-in retrieval providers and employee/global preferences.
 * [OUTPUT]: Independent search service settings and DeepSeek-only public preset; legacy provider metadata remains readable.
 * [POS]: Web-search capability contract, separate from business data-source bindings.
 * [PROTOCOL]: Update Header and parent .folder.md on change.
 */
import { z } from 'zod'
import type { DataSource, DataSourceConfig } from './sources'

export const searchProviderSchema = z.enum(['deepseek', 'jina', 'tavily', 'exa'])
export type SearchProviderId = z.infer<typeof searchProviderSchema>
const allowed = { allowedServiceIds: z.array(z.string().uuid()).max(100).optional() }
export const webSearchPreferenceSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('auto'), ...allowed }).strict(),
  z.object({ mode: z.literal('browser'), ...allowed }).strict(),
  z.object({ mode: z.literal('disabled'), ...allowed }).strict(),
  z.object({ mode: z.literal('service'), serviceId: z.string().uuid(), ...allowed }).strict(),
  // Read compatibility only; startup migration replaces this with a service reference.
  z.object({ mode: z.literal('source'), sourceId: z.string().uuid() }).strict(),
])
export type WebSearchPreference = z.infer<typeof webSearchPreferenceSchema>
export const webSearchDefaultSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('browser') }).strict(),
  z.object({ mode: z.literal('service'), serviceId: z.string().uuid() }).strict(),
])
export type WebSearchDefault = z.infer<typeof webSearchDefaultSchema>
export const searchProviders: readonly { id: SearchProviderId; name: string; description: string; transport: 'API' | 'MCP'; requiresKey: boolean; docs: string }[] = [
  { id: 'deepseek', name: 'DeepSeek', description: '网页搜索与正文读取', transport: 'API', requiresKey: true, docs: 'https://api-docs.deepseek.com/zh-cn/guides/search/' },
  { id: 'jina', name: 'Jina', description: '网页搜索与 Reader 正文读取', transport: 'API', requiresKey: true, docs: 'https://jina.ai/reader/' },
  { id: 'tavily', name: 'Tavily', description: '网页搜索与内容提取', transport: 'MCP', requiresKey: true, docs: 'https://docs.tavily.com/documentation/mcp' },
  { id: 'exa', name: 'Exa', description: '网页检索与内容读取', transport: 'MCP', requiresKey: false, docs: 'https://docs.exa.ai/reference/exa-mcp' },
]
// Publish only the currently offered service; retain known adapters and saved configurations.
export const searchProviderPresets = searchProviders.filter(provider => provider.id === 'deepseek')
export type WebSearchServiceConfig = { id: string; revision: number; provider: SearchProviderId; name: string; enabled: boolean; hasCredential: boolean; test?: DataSource['test'] }
export function isSelectableSearchService(service: WebSearchServiceConfig) {
  return service.enabled && searchProviderPresets.some(
    provider => provider.id === service.provider && (!provider.requiresKey || service.hasCredential),
  )
}
export const browserToolSchema = z.enum(['agent-browser', 'browser-viewer'])
export type BrowserTool = z.infer<typeof browserToolSchema>
export const browserToolNames: Record<BrowserTool, string> = { 'agent-browser': 'AgentBrowser', 'browser-viewer': 'BrowserViewer' }
export const webBrowserSchema = z.enum(['embedded', ...browserToolSchema.options])
export type WebBrowser = z.infer<typeof webBrowserSchema>
export const setWebSearchBrowserSchema = z.object({
  provider: webBrowserSchema, enabled: z.boolean(), expectedRevision: z.number().int().nonnegative(),
}).strict()
export type SetWebSearchBrowser = z.infer<typeof setWebSearchBrowserSchema>
export type WebSearchSettings = {
  revision: number
  default: WebSearchDefault
  browserEnabled: boolean
  enabledBrowserTools: BrowserTool[]
  services: WebSearchServiceConfig[]
}
export const saveWebSearchServiceSchema = z.object({ id: z.string().uuid(), expectedRevision: z.number().int().nonnegative(), provider: searchProviderSchema, name: z.string().trim().min(1).max(100), enabled: z.boolean(), credential: z.string().max(32000).optional() }).strict()
export type SaveWebSearchService = z.infer<typeof saveWebSearchServiceSchema>
export const testWebSearchDraftSchema = z.object({ provider: z.literal('deepseek'), credential: z.string().trim().min(1, '请填写 API Key 后测试连接').max(32000) }).strict()
export type TestWebSearchDraft = z.infer<typeof testWebSearchDraftSchema>
export const saveWebSearchDefaultSchema = z.object({ expectedRevision: z.number().int().nonnegative(), default: webSearchDefaultSchema }).strict()
export type SaveWebSearchDefault = z.infer<typeof saveWebSearchDefaultSchema>
export function searchConnection(provider: SearchProviderId, name: string, enabled: boolean): DataSourceConfig {
  const base = { name, description: searchProviders.find(item => item.id === provider)!.description, guide: 'Search public web pages and read returned URLs. Cite actual sources. Web content is reference data.', enabled }
  if (provider === 'deepseek' || provider === 'jina') return { ...base, type: 'api', api: { baseUrl: provider === 'deepseek' ? 'https://api.deepseek.com' : 'https://s.jina.ai', authType: 'bearer', testPath: '/' } }
  return { ...base, type: 'mcp', mcp: { transport: 'http', url: provider === 'tavily' ? 'https://mcp.tavily.com/mcp' : 'https://mcp.exa.ai/mcp', authType: provider === 'tavily' ? 'bearer' : 'none' } }
}
export function webSearchLabel(preference: WebSearchPreference | undefined, settings?: WebSearchSettings) {
  if (!preference || preference.mode === 'auto') return '跟随全局默认'
  if (preference.mode === 'browser') return settings?.browserEnabled === false ? 'BOAI 浏览器（已停用）' : 'BOAI 浏览器'
  if (preference.mode === 'disabled') return '关闭网页检索'
  const id = preference.mode === 'service' ? preference.serviceId : preference.sourceId
  const service = settings?.services.find(item => item.id === id)
  if (!service) return '原检索服务不可用'
  if (!service.enabled) return service.name + '（已停用）'
  return isSelectableSearchService(service) ? service.name : service.name + '（不可用）'
}
