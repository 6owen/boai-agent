// @vitest-environment jsdom
/*
 * [OUTPUT]: 验证插件分组、浏览器独立打开、同名员工与会话分别定位和诊断分行。
 * [INPUT]: 设置组件、受控插件配置与仅用于测试的缓存读写。
 * [OUTPUT]: 验证页面导航、按需加载、浏览器启停和确认清理后的复查。
 * [POS]: 设置页组件回归，不启动桌面应用。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { DesktopApi } from '../packages/shared/src/ipc'
import type { Snapshot } from '../packages/shared/src/domain'
import { usePlugins } from '../apps/electron/src/renderer/stores/plugins'
import { PluginSettingsPage } from '../apps/electron/src/renderer/pages/settings/plugins'
import { StorageSettings } from '../apps/electron/src/renderer/pages/settings/storage'
import { WebSearchSettingsPage } from '../apps/electron/src/renderer/pages/settings/web-search'
import { configurationSettingsShortcuts, personalSettingsShortcuts } from '../apps/electron/src/renderer/pages/settings/settings-navigation'
import { bundledRuntimePlugins } from '../packages/shared/src/plugins/runtime-catalog'

let host: HTMLDivElement, root: Root
const button = (name: string) => [...document.querySelectorAll<HTMLButtonElement>('button, [role=switch]')].find(element => element.textContent === name || element.getAttribute('aria-label') === name)!
const click = async (name: string) => { await act(async () => button(name).click()) }
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('PointerEvent', MouseEvent)
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  Element.prototype.getAnimations = () => []
  window.matchMedia = vi.fn().mockImplementation(() => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  usePlugins.setState({ settings: { revision: 3, disabledIds: [] }, ready: true, busy: undefined, error: '' })
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  delete (window as Partial<Window>).boai
  host.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals()
})

it('keeps removed destinations out of both menus and loads ACP extensions only when expanded', async () => {
  const tabs = [...personalSettingsShortcuts, ...configurationSettingsShortcuts].map(item => item.id)
  expect(tabs).not.toContain('data')
  expect(tabs).not.toContain('desktop-activity')
  expect(tabs).toEqual(expect.arrayContaining(['plugins', 'web-search', 'storage']))
  const request = vi.fn(async () => ({ revision: 1, plugins: [{ manifest: bundledRuntimePlugins[0], bundled: true, enabled: true, inUse: 0 }] }))
  const api = window.boai = { request } as unknown as DesktopApi
  await act(async () => root.render(h(PluginSettingsPage, { api })))
  expect(request).not.toHaveBeenCalled()
  expect(host.querySelector('[aria-label="Office 预览"]')).not.toBeNull()
  expect(host.querySelector('[aria-label="AgentBrowser"]')).toBeNull()
  expect(host.textContent).not.toMatch(/网页检索|DeepSeek|AgentBrowser|BrowserViewer/)
  expect(host.querySelector('[aria-label="搜索插件"]')).toBeNull()
  expect(host.querySelector('[aria-label="PDF 预览"]')).not.toBeNull()
  expect(host.querySelector('[aria-label="Base46 配色"]')).not.toBeNull()
  await click('本机 Agent 扩展')
  expect(request).toHaveBeenCalledExactlyOnceWith('listRuntimePlugins', undefined)
  expect(button('Pi运行时')).toBeDefined()
  await click('本机 Agent 扩展')
  expect(button('Pi运行时')).toBeUndefined()
})

it('keeps the saved route when unavailable and toggles only the chosen browser without launching it', async () => {
  const request = vi.fn(async (method: string) => {
    const initial = { revision: 7, default: { mode: 'service', serviceId: 'stale' }, browserEnabled: true, enabledBrowserTools: [], services: [] }
    if (method === 'getWebSearchSettings') return initial
    if (method === 'setWebSearchBrowser') return { ...initial, revision: 8, enabledBrowserTools: ['agent-browser'] }
    throw new Error('Unexpected ' + method)
  })
  const api = window.boai = { request } as unknown as DesktopApi
  await act(async () => root.render(h(WebSearchSettingsPage, { api, active: true })))
  expect(host.textContent).toContain('原检索服务（不可用）')
  expect(request).toHaveBeenCalledExactlyOnceWith('getWebSearchSettings', undefined)
  await click('AgentBrowser')
  expect(request).toHaveBeenCalledWith('setWebSearchBrowser', { provider: 'agent-browser', enabled: true, expectedRevision: 7 })
  expect(button('AgentBrowser').getAttribute('aria-checked')).toBe('true')
  expect(button('BrowserViewer').getAttribute('aria-checked')).toBe('false')
  expect(button('BOAI 浏览器').getAttribute('aria-checked')).toBe('true')
  expect(request).toHaveBeenCalledTimes(2)
})

it('rechecks the search setting exactly once after a lost reply without resending the switch', async () => {
  let reads = 0
  const request = vi.fn(async (method: string) => {
    if (method === 'setWebSearchBrowser') throw new Error('回执丢失')
    if (method !== 'getWebSearchSettings') throw new Error('Unexpected ' + method)
    const updated = ++reads > 1
    return { revision: updated ? 2 : 1, default: { mode: 'browser' }, browserEnabled: true, enabledBrowserTools: updated ? ['browser-viewer'] : [], services: [] }
  })
  const api = window.boai = { request } as unknown as DesktopApi
  await act(async () => root.render(h(WebSearchSettingsPage, { api, active: true })))
  await click('BrowserViewer')
  expect(request.mock.calls.map(([method]) => method)).toEqual(['getWebSearchSettings', 'setWebSearchBrowser', 'getWebSearchSettings'])
  expect(button('BrowserViewer').getAttribute('aria-checked')).toBe('true')
  expect(host.textContent).not.toContain('插件')
})

it('keeps a disabled browser preference visible without switching to a service that lacks a key', async () => {
  usePlugins.setState({ settings: { revision: 4, readOnly: true, disabledIds: [] } })
  const request = vi.fn(async () => ({
    revision: 3, default: { mode: 'browser' }, browserEnabled: false, enabledBrowserTools: [],
    services: [{ id: 'deepseek', provider: 'deepseek', name: 'DeepSeek', enabled: true, hasCredential: false }],
  }))
  const api = window.boai = { request } as unknown as DesktopApi
  await act(async () => root.render(h(WebSearchSettingsPage, { api, active: true })))
  expect(button('BOAI 浏览器').getAttribute('aria-checked')).toBe('false')
  expect(host.textContent).toContain('BOAI 浏览器（已停用）')
  expect(host.textContent).toContain('待配置密钥')
  expect(request).toHaveBeenCalledExactlyOnceWith('getWebSearchSettings', undefined)
})

it('opens the embedded browser from its own button without changing employee access', async () => {
  const request = vi.fn(async (method: string) => {
    if (method === 'getWebSearchSettings') return { revision: 1, default: { mode: 'browser' }, browserEnabled: false, enabledBrowserTools: [], services: [] }
    if (method !== 'openBrowser') throw new Error('Unexpected ' + method)
  })
  const api = window.boai = { request } as unknown as DesktopApi
  await act(async () => root.render(h(WebSearchSettingsPage, { api, active: true })))
  await click('打开 BOAI 浏览器')
  expect(request).toHaveBeenLastCalledWith('openBrowser', {})
  expect(request).toHaveBeenCalledTimes(2)
  expect(button('BOAI 浏览器').getAttribute('aria-checked')).toBe('false')
})

it('navigates only from storage action buttons and keeps summary and export independent', async () => {
  const snapshot = { agents: [{ id: 'a', name: '研究员' }], conversations: [
    { id: 'c', title: '原会话', agentIds: ['a'], kind: 'direct' },
    { id: 'old', title: '旧群', agentIds: ['a'], kind: 'group', mergedInto: 'g' },
    { id: 'g', title: '周报', agentIds: ['a'], kind: 'group' },
  ] } as unknown as Snapshot
  const request = vi.fn(async (method: string) => {
    if (method === 'listStorageProcesses') return []
    if (method === 'getStorageReport') return {
      employees: [{ id: 'a', files: 2, conversations: 1, bytes: 400 }],
      conversations: [{ id: 'c', files: 2, messages: 8, bytes: 200 }, { id: 'old', files: 1, messages: 3, bytes: 25 }],
      categories: { workspaces: 400 }, totalBytes: 400, freeBytes: null, scannedAt: new Date().toISOString(),
    }
    if (method === 'getDiagnosticsSnapshot') return { summary: ['测试摘要'] }
    throw new Error('Unexpected ' + method)
  })
  const onOpenEmployee = vi.fn(), onOpenConversation = vi.fn(), exportDiagnostics = vi.fn(async () => null)
  const api = { request, exportDiagnostics } as unknown as DesktopApi
  await act(async () => root.render(h(StorageSettings, { api, active: true, snapshot, onOpenEmployee, onOpenConversation })))
  expect(button('打开目录')).toBeUndefined()
  const titles = [...host.querySelectorAll('strong')]
  expect(titles.map(element => element.textContent)).toEqual(['研究员', '研究员', '周报'])
  for (const title of titles) await act(async () => title.click())
  expect(onOpenEmployee).not.toHaveBeenCalled()
  expect(onOpenConversation).not.toHaveBeenCalled()
  await click('打开员工 研究员')
  expect(onOpenEmployee).toHaveBeenCalledExactlyOnceWith('a')
  await click('打开会话 研究员')
  expect(onOpenConversation).toHaveBeenCalledExactlyOnceWith('c')
  await click('打开会话 周报')
  expect(onOpenConversation).toHaveBeenLastCalledWith('g')
  expect(onOpenEmployee).toHaveBeenCalledTimes(1)
  expect(button('导出诊断').parentElement).not.toBe(button('查看摘要').parentElement)
  await click('导出诊断')
  expect(exportDiagnostics).toHaveBeenCalledTimes(1)
  expect(request).not.toHaveBeenCalledWith('getDiagnosticsSnapshot', undefined)
  await click('查看摘要')
  expect(document.body.textContent).toContain('测试摘要')
  expect(exportDiagnostics).toHaveBeenCalledTimes(1)
})

it.each([false, true])('checks cache only when visible, confirms once and remeasures without replay on lost response (%s)', async lost => {
  const snapshot = { agents: [], conversations: [], dataPath: '/fixture' } as unknown as Snapshot
  const request = vi.fn(async (method: string) => {
    if (method === 'listStorageProcesses') return []
    if (method === 'getStorageReport') return { employees: [], conversations: [], categories: {}, totalBytes: 0, freeBytes: null, scannedAt: new Date().toISOString() }
    throw new Error('Unexpected ' + method)
  })
  let bytes = 8_000_000
  const httpCache = vi.fn(async (action: string) => {
    const before = bytes
    if (action === 'clear') { bytes = 0; if (lost) throw new Error('回执丢失') }
    return { before, bytes }
  })
  const api = { request, httpCache } as unknown as DesktopApi
  const render = (active: boolean) => act(async () => root.render(h(StorageSettings, { api, active, snapshot, onOpenEmployee: vi.fn(), onOpenConversation: vi.fn() })))
  await render(false)
  expect(httpCache).not.toHaveBeenCalled()
  await render(true)
  expect(host.textContent).toContain('8 MB')
  expect(host.textContent).not.toContain('备份')
  await click('清理缓存')
  await click('取消')
  expect(httpCache).toHaveBeenCalledExactlyOnceWith('size')
  await click('清理缓存')
  await click('确认清理')
  expect(httpCache.mock.calls.flat()).toEqual(lost ? ['size', 'clear', 'size'] : ['size', 'clear'])
  expect(button('清理缓存').disabled).toBe(true)
  expect(request.mock.calls.filter(([name]) => name === 'getStorageReport')).toHaveLength(2)
})
