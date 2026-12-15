// @vitest-environment jsdom
/*
 * [INPUT]: 设置组件、受控插件配置与仅用于测试的缓存读写。
 * [OUTPUT]: 验证页面导航、按需加载、网页插件启停和确认清理后的复查。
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
  const open = vi.fn()
  const request = vi.fn(async () => ({ revision: 1, plugins: [{ manifest: bundledRuntimePlugins[0], bundled: true, enabled: true, inUse: 0 }] }))
  const api = window.boai = { request } as unknown as DesktopApi
  await act(async () => root.render(h(PluginSettingsPage, { api, onOpenWebSearch: open })))
  expect(request).not.toHaveBeenCalled()
  expect(host.querySelector('[aria-label="Office 预览"]')).not.toBeNull()
  expect(host.querySelector('[aria-label="AgentBrowser"]')).toBeNull()
  await click('网页检索与浏览器')
  expect(open).toHaveBeenCalledOnce()
  await click('本机 Agent 扩展')
  expect(request).toHaveBeenCalledExactlyOnceWith('listRuntimePlugins', undefined)
  expect(button('Pi运行时')).toBeDefined()
  await click('本机 Agent 扩展')
  expect(button('Pi运行时')).toBeUndefined()
})

it('keeps the saved route when unavailable and toggles only the chosen browser without launching it', async () => {
  const request = vi.fn(async (method: string) => {
    if (method === 'getWebSearchSettings') return { revision: 7, default: { mode: 'service', serviceId: 'stale' }, services: [] }
    if (method === 'setPluginEnabled') return { revision: 4, disabledIds: [], enabledIds: ['boai.browser.agent-browser'] }
    throw new Error('Unexpected ' + method)
  })
  const api = window.boai = { request } as unknown as DesktopApi
  await act(async () => root.render(h(WebSearchSettingsPage, { api, active: true })))
  expect(host.textContent).toContain('原检索服务（不可用）')
  expect(request).toHaveBeenCalledExactlyOnceWith('getWebSearchSettings', undefined)
  await click('AgentBrowser')
  expect(request).toHaveBeenCalledWith('setPluginEnabled', { id: 'boai.browser.agent-browser', enabled: true, expectedRevision: 3 })
  expect(button('AgentBrowser').getAttribute('aria-checked')).toBe('true')
  expect(button('BrowserViewer').getAttribute('aria-checked')).toBe('false')
  expect(button('BOAI 浏览器').getAttribute('aria-checked')).toBe('true')
  expect(request).toHaveBeenCalledTimes(2)
})

it('keeps a disabled browser preference visible without switching to a service that lacks a key', async () => {
  usePlugins.setState({ settings: { revision: 4, disabledIds: ['boai.browser.embedded'] } })
  const request = vi.fn(async () => ({
    revision: 3, default: { mode: 'browser' }, browserEnabled: false,
    services: [{ id: 'deepseek', provider: 'deepseek', name: 'DeepSeek', enabled: true, pluginEnabled: true, hasCredential: false }],
  }))
  const api = window.boai = { request } as unknown as DesktopApi
  await act(async () => root.render(h(WebSearchSettingsPage, { api, active: true })))
  expect(button('BOAI 浏览器').getAttribute('aria-checked')).toBe('false')
  expect(host.textContent).toContain('BOAI 浏览器（已停用）')
  expect(host.textContent).toContain('待配置密钥')
  expect(request).toHaveBeenCalledExactlyOnceWith('getWebSearchSettings', undefined)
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
