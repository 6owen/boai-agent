// @vitest-environment jsdom
/*
 * [INPUT]: 本机启动配置、扫描候选、员工和隔离的 DesktopApi。
 * [OUTPUT]: 验证 服务商页的 API 与本机 Agent 分区、按需发现、托管升级后的程序去重和按 ID 定位/编辑配置。
 * [POS]: 设置组件交互回归。
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { DigitalAgent, LaunchProfile } from '@boai/shared/domain'
import type { DesktopApi } from '@boai/shared/ipc'
import { availableAgentCandidates } from '../apps/electron/src/renderer/pages/settings/local-agent-catalog'
import type { DetectedLocalAgent } from '@boai/shared/domain/local-configs'
import { LocalAgents } from '../apps/electron/src/renderer/pages/settings/local-agents'
import { DesktopNotificationProvider } from '../apps/electron/src/renderer/components/app-shell/notification-center'
import { notify } from '@boai/ui/sonner'
import { configurationSettingsShortcuts } from '../apps/electron/src/renderer/pages/settings/settings-navigation'

const profile: LaunchProfile = { id: 'a', name: '我的 Claude', protocol: 'claude-cli', executable: '/bin/claude', args: [], hostAccessAcknowledged: true, useExistingLogin: true, revision: 1, executableHash: 'hash', verified: { name: 'Claude', version: '2.0', checkedAt: 'now', protocolVersion: 1 } }
const employee = (name: string, profileId: string) => ({ name, id: name, executionBackend: { kind: 'claude-local', profileId } }) as DigitalAgent
const employees = [employee('写手', 'a'), employee('另一个员工', 'b')]
const request = vi.fn(async (method: string, input?: unknown) => {
  switch (method) {
    case 'listLaunchProfiles': return [profile]
    case 'getLaunchProfileStatus': return { profile, status: 'available', detail: '' }
    case 'testLaunchProfile': return profile.verified
    case 'listRuntimePlugins': return { plugins: [] }
    case 'getLocalAgentPreferences': return { promptCacheTtl: 'default', compactBeforeExpiry: true, hiddenModels: [] }
    case 'getLaunchProfileModelCatalog': case 'getDetectedAgentModels': return []
    case 'openLocalAgentLogin': return
    case 'scanLocalAgents': return { agents: [
      { name: 'Claude', candidateId: '1', executable: profile.executable, protocol: 'claude-cli', availability: 'available' },
      { name: '我的 ACP', candidateId: '2', executable: '/bin/native', protocol: 'acp', availability: 'available' },
      { name: '未接入', candidateId: '3', executable: '/bin/other', availability: 'unsupported' },
    ], logins: [{ providerName: '隔离的 API 配置' }], skippedFiles: 0 }
    case 'prepareDetectedLocalAgent': return { name: '我的 ACP', executable: '/bin/native', protocol: 'acp', args: [], useExistingLogin: true }
    default: throw new Error('Unexpected IPC: ' + method + ' ' + JSON.stringify(input))
  }
})
const api = { request } as unknown as DesktopApi, refresh = vi.fn(async () => {})
const originalAnimations = Element.prototype.getAnimations
let host: HTMLDivElement, root: Root
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  Element.prototype.getAnimations = () => []
  vi.clearAllMocks()
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals()
  if (originalAnimations) Element.prototype.getAnimations = originalAnimations
  else Reflect.deleteProperty(Element.prototype, 'getAnimations')
})
const findButton = (label: string) => Array.from(document.querySelectorAll('button')).find(button => (button.getAttribute('aria-label') || button.textContent) === label)
async function click(label: string) {
  const button = findButton(label)
  expect(button, label).toBeTruthy()
  await act(async () => button!.click())
}
async function editFromMenu(label: string) {
  await click(label)
  const items = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
  expect(items.map(item => item.textContent)).toEqual(['编辑', '测试连接', '检查更新', '停用'])
  await act(async () => items[0]!.click())
}
const renderAgents = () => act(async () => root.render(createElement(LocalAgents, { active: true, api, employees, refresh })))

it.each(['管理 我的 Claude', '我的 ACP 配置'])('removes the row menu as soon as %s opens details', async label => {
  await renderAgents()
  await click(label)
  const menu = document.querySelector<HTMLElement>('[data-slot="dropdown-menu-content"]')!
  // jsdom has no CSS animations. Keep this popup's exit pending while the list hides.
  let finishExit!: () => void
  const finished = new Promise<void>(resolve => { finishExit = resolve })
  Object.defineProperty(menu, 'getAnimations', { value: () => [{ finished }] })
  const edit = menu.querySelector<HTMLElement>('[role="menuitem"]')!
  await act(async () => edit.click())
  expect(host.querySelector('[aria-label="本机 Agent 详情"]')).not.toBeNull()
  expect(menu.isConnected).toBe(false)
  finishExit()
  await click('关闭本机 Agent 详情')
  expect(document.querySelector('[data-slot="dropdown-menu-content"]')).toBeNull()
  await click(label)
  expect(document.querySelector('[role="menuitem"]')?.textContent).toBe('编辑')
})

it('lists API connections above local agents under one provider destination', async () => {
  expect(configurationSettingsShortcuts.filter(item => item.id === 'connections').map(item => item.label)).toEqual(['服务商'])
  expect(configurationSettingsShortcuts.map(item => item.label)).not.toContain('本机 Agent')
  await renderAgents()
  expect([...host.querySelectorAll('h3.settings-section-title')].map(el => el.textContent)).toEqual(['模型连接', '本机 Agent'])
  expect(host.textContent).toContain('添加连接')
  expect(host.textContent).toContain('我的 Claude')
  const toolbar = host.querySelector('[aria-label="扫描本机 Agent"]')!.parentElement!
  expect(toolbar.querySelector('input')).toBeNull()
  expect(findButton('手动添加')?.disabled).toBe(false)
  expect(request.mock.calls.map(([method]) => method)).toEqual(['listLaunchProfiles', 'scanLocalAgents'])
  expect(findButton('我的 ACP 配置')).toBeDefined()
  await click('扫描本机 Agent')
  expect(findButton('Claude 配置')).toBeUndefined()
  expect(findButton('未接入 配置')?.disabled).toBe(true)
  expect(host.textContent).not.toContain('隔离的 API 配置')
  await editFromMenu('我的 ACP 配置')
  expect(request).toHaveBeenCalledWith('prepareDetectedLocalAgent', { candidateId: '2', global: true })
  expect(host.querySelector('[aria-current=page]')?.textContent).toBe('我的 ACP')
  expect(findButton('重新连接')).toBeUndefined()
  await click('添加配置')
  expect(document.querySelector('[role=dialog]')?.textContent).toContain('配置本机 Agent')
  expect(request.mock.calls.map(([method]) => method)).not.toContain('saveLaunchProfile')
})

it('opens the exact runtime and lists only employees bound to it', async () => {
  await renderAgents(); await editFromMenu('管理 我的 Claude')
  expect(request).toHaveBeenCalledWith('getLaunchProfileStatus', { id: 'a' })
  const breadcrumb = host.querySelector('header nav[aria-label="本机 Agent 导航"]')
  expect(breadcrumb?.querySelector('[aria-current="page"]')?.textContent).toBe(profile.name)
  expect(breadcrumb?.querySelector('button')?.textContent).toBe('服务商')
  for (const label of [profile.executable, '使用本机已有配置', '写手']) expect(host.textContent).toContain(label)
  expect(host.querySelector('[data-slot=badge]')?.textContent).toBe('可用')
  expect(host.textContent).not.toContain('另一个员工')
  await click('重新连接')
  expect(request).toHaveBeenCalledWith('openLocalAgentLogin', { id: 'a', expectedRevision: 1 })
  await click('测试连接')
  expect(request).toHaveBeenCalledWith('testLaunchProfile', { id: 'a' })
  await click('返回服务商')
  await editFromMenu('我的 ACP 配置')
  await click('添加配置')
  expect(document.querySelector<HTMLInputElement>('input[value="我的 ACP"]')?.value).toBe('我的 ACP')
  await click('关闭 Agent 配置')
  await click('返回服务商')
  await click('手动添加')
  expect(document.querySelectorAll('[role=dialog]')).toHaveLength(1)
  expect(findButton('选择目录加载')).toBeDefined()
  await click('关闭 Agent 配置')
  expect(document.querySelector('[role=dialog]')).toBeNull()
})

it('saves a custom API in the catalog and a manual ACP program from the local agent section', async () => {
  const desktop = { request: vi.fn(async (method: string, input?: unknown) => {
    if (method === 'saveConnection') return { id: 'custom-api', revision: 1 }
    if (method === 'saveLaunchProfile') return { ...profile, id: 'custom-agent' }
    return request(method, input)
  }) } as unknown as DesktopApi
  await act(async () => root.render(createElement(LocalAgents, { api: desktop, active: true, employees, refresh })))
  await click('添加连接')
  const nested = () => document.querySelector<HTMLElement>('.connection-dialog')!
  const fill = async (field: HTMLInputElement, value: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, value)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await click('添加自定义服务商')
  await fill(nested().querySelector('input[placeholder="为这个连接起个名字"]')!, '私有模型')
  await fill(nested().querySelector('input[type=url]')!, 'https://example.test/v1')
  await act(async () => nested().querySelector<HTMLButtonElement>('[aria-label="手动编辑模型"]')!.click())
  await fill(nested().querySelector('input[aria-label="默认模型 ID"]')!, 'example-model')
  await act(async () => nested().querySelector<HTMLButtonElement>('button[type=submit]')!.click())
  expect(desktop.request).toHaveBeenCalledWith('saveConnection', expect.objectContaining({ name: '私有模型', providerPreset: 'openai-compatible', defaultModel: 'example-model' }))
  expect(nested()).toBeNull()
  expect(document.querySelector('.provider-manager')).not.toBeNull()
  expect(findButton('添加自定义 ACP 服务商')).toBeUndefined()
  await click('关闭模型连接配置')
  await click('手动添加')
  await fill(nested().querySelector('input[placeholder="为这个 Agent 起个名字"]')!, '私有 Agent')
  await fill(nested().querySelector('input[placeholder^="例如 codex"]')!, '/example/codex-acp')
  await act(async () => nested().querySelector<HTMLButtonElement>('button[type=submit]')!.click())
  expect(desktop.request).toHaveBeenCalledWith('saveLaunchProfile', expect.objectContaining({ name: '私有 Agent', executable: '/example/codex-acp', protocol: 'acp' }))
  expect(nested()).toBeNull()
  expect(document.querySelector('.provider-manager')).toBeNull()
  expect(refresh).toHaveBeenCalledTimes(2)
})

it('keeps the usage switch on and names the employees in Sonner from either disable action', async () => {
  vi.stubGlobal('PointerEvent', MouseEvent)
  const info = vi.spyOn(notify, 'info')
  const req = vi.fn(async (method: string, input?: unknown) => method === 'setLocalAgentEnabled' ? { inUseBy: ['写手'] } : request(method, input))
  try {
    await act(async () => root.render(createElement(LocalAgents, { active: true, api: { request: req } as unknown as DesktopApi, employees, refresh })))
    await editFromMenu('管理 我的 Claude')
    const usage = host.querySelector<HTMLElement>('[role="switch"][aria-label="使用 我的 Claude"]')!
    expect(usage.hasAttribute('data-disabled')).toBe(false)
    await act(async () => usage.click())
    expect(usage.getAttribute('aria-checked')).toBe('true')
    expect(info).toHaveBeenCalledWith('写手 正在使用 我的 Claude。请先更改该员工的模型，再关闭 我的 Claude。')
    await click('返回服务商')
    await click('管理 我的 Claude')
    const disable = [...document.querySelectorAll<HTMLElement>('[role=menuitem]')].find(el => el.textContent === '停用')!
    await act(async () => disable.click())
    expect(info).toHaveBeenCalledTimes(2)
    expect(req).toHaveBeenCalledWith('setLocalAgentEnabled', { profileId: 'a', enabled: false })
  } finally { info.mockRestore() }
})

it('checks releases and tests the selected program directly from its list menu', async () => {
  const req = vi.fn(async (method: string, input?: unknown) => {
    if (method === 'getLocalAgentRelease') return '2.5'
    if (method === 'testLaunchProfileDraft') return profile.verified
    return request(method, input)
  })
  await act(async () => root.render(createElement(LocalAgents, { api: { request: req } as unknown as DesktopApi, active: true, employees, refresh })))
  const menuAction = async (label: string, action: string) => {
    await click(label)
    const item = [...document.querySelectorAll<HTMLElement>('[role=menuitem]')].find(element => element.textContent === action)!
    await act(async () => item.click())
  }
  await menuAction('管理 我的 Claude', '测试连接')
  expect(req).toHaveBeenCalledWith('testLaunchProfile', { id: profile.id })
  await menuAction('管理 我的 Claude', '检查更新')
  expect(req).toHaveBeenCalledWith('getLocalAgentRelease', { provider: 'claude' })
  await menuAction('我的 ACP 配置', '测试连接')
  expect(req).toHaveBeenCalledWith('testLaunchProfileDraft', expect.objectContaining({ executable: '/bin/native', hostAccessAcknowledged: true }))
  expect(host.querySelector('[aria-current=page]')).toBeNull()
  expect(req.mock.calls.map(([method]) => method)).not.toContain('saveLaunchProfile')
  await editFromMenu('管理 我的 Claude')
  expect(host.textContent).toContain('2.0 · 最新版本 2.5')
})

it('groups model counts, refresh and bulk visibility in the model header', async () => {
  let hiddenModels: string[] = []
  const models = [{ value: 'one' }, { value: 'two' }]
  const req = vi.fn(async (method: string, input?: unknown) => {
    if (method === 'getLaunchProfileModelCatalog') return models
    if (method === 'changeLocalAgentPreferences') {
      const { change } = input as { change: { visible: boolean; models: string[] } }
      hiddenModels = change.visible ? [] : change.models
      return { hiddenModels }
    }
    return request(method, input)
  })
  await act(async () => root.render(createElement(LocalAgents, { api: { request: req } as unknown as DesktopApi, active: true, employees, refresh })))
  await editFromMenu('管理 我的 Claude')
  const header = findButton('全部隐藏')?.closest('.settings-section-heading')
  expect(header?.querySelector('h3')?.textContent).toContain('2 个模型中有 2 个显示')
  expect(header?.querySelector('[aria-label=刷新模型]')).toBeTruthy()
  await click('全部隐藏')
  expect(header?.querySelector('h3')?.textContent).toContain('2 个模型中有 0 个显示')
  await click('刷新模型'); await click('全部显示')
  expect(req.mock.calls.filter(([method]) => method === 'getLaunchProfileModelCatalog')).toHaveLength(2)
  expect(header?.querySelector('h3')?.textContent).toContain('2 个模型中有 2 个显示')
})

it('adds a discovered program only after save and refreshes the configured list', async () => {
  let saved = false
  const stored = { ...profile, id: 'new', name: '我的 ACP', executable: '/bin/native', protocol: 'acp', verified: undefined }
  const savingApi = { request: vi.fn(async (method: string, input?: unknown) => {
    if (method === 'saveLaunchProfile') { saved = true; return stored }
    if (method === 'listLaunchProfiles') return saved ? [profile, stored] : [profile]
    return request(method, input)
  }) } as unknown as DesktopApi
  await act(async () => root.render(createElement(LocalAgents, { api: savingApi, active: true, refresh, employees })))
  await editFromMenu('我的 ACP 配置'); await click('添加配置')
  expect(saved).toBe(false)
  await click('保存')
  expect(savingApi.request).toHaveBeenCalledWith('saveLaunchProfile', expect.objectContaining({ protocol: 'acp', executable: '/bin/native', hostAccessAcknowledged: true }))
  expect(refresh).toHaveBeenCalledTimes(1)
  expect(host.querySelector('[aria-current=page]')?.textContent).toBe('我的 ACP')
  await click('返回服务商')
  expect(findButton('管理 我的 ACP')).toBeDefined()
  expect(findButton('我的 ACP 配置')).toBeUndefined()
  expect(document.querySelector('[role=dialog]')).toBeNull()
})

it('opens the existing employee configuration directly and drops the editor when inactive', async () => {
  const props = { active: true, api, employees, refresh, target: { profileId: profile.id, profiles: [profile], requestId: 'first' } }
  await act(async () => root.render(createElement(LocalAgents, props)))
  expect(document.querySelector<HTMLInputElement>('input[value="我的 Claude"]')?.value).toBe(profile.name)
  expect(request.mock.calls.map(([method]) => method)).not.toContain('scanLocalAgents')
  await act(async () => root.render(createElement(LocalAgents, { ...props, active: false })))
  expect(document.querySelector('[role=dialog]')).toBeNull()
})

it('reconnects a globally discovered Pi without saving it or launching login during discovery', async () => {
  const runtimePlugin = { pluginId: 'boai.runtime.pi', providerId: 'pi', packageHash: 'hash' }
  const pi = { candidateId: 'pi-found', name: 'Pi', executable: '/bin/pi', availability: 'available', protocol: 'runtime-plugin', runtimePlugin }
  const req = vi.fn(async (method: string, input?: unknown) => {
    if (method === 'listLaunchProfiles') return []
    if (method === 'scanLocalAgents') return { agents: [pi], logins: [], skippedFiles: 0 }
    if (method === 'prepareDetectedLocalAgent') return { ...pi, args: [], useExistingLogin: true }
    return request(method, input)
  })
  const props = { api: { request: req } as unknown as DesktopApi, active: true, employees: [], refresh }
  await act(async () => root.render(createElement(LocalAgents, props)))
  await editFromMenu('Pi 配置')
  const list = host.querySelector('[aria-label="服务商"]')!.closest<HTMLElement>('.page-scroll')!
  expect(list.hidden).toBe(true)
  const detail = host.querySelector('[aria-label="本机 Agent 详情"]')!
  const viewport = detail.querySelector('[data-slot="scroll-fade"]')!
  expect(viewport.classList.contains('scroll-fade-t')).toBe(true)
  expect(viewport.previousElementSibling).toBe(detail.querySelector('header'))
  expect(detail.closest('.settings-page-transition.t-panel-slide')).toBe(list.parentElement)
  expect(host.textContent).not.toContain('在 Pi 终端输入 /login')
  const help = findButton('登录命令说明')!
  await act(async () => help.focus())
  expect(document.querySelector('[data-slot="tooltip-content"]')?.textContent).toBe('在 Pi 终端输入 /login')
  await act(async () => help.blur())
  expect(req.mock.calls.map(([method]) => method)).not.toContain('openLocalAgentLogin')
  await click('重新连接')
  expect(req).toHaveBeenCalledWith('openLocalAgentLogin', { candidateId: 'pi-found' })
  await click('关闭本机 Agent 详情')
  expect(list.isConnected && !list.hidden).toBe(true)
  expect(host.querySelector('[aria-label="本机 Agent 详情"]')).toBeNull()
  expect(req.mock.calls.filter(([method]) => method === 'scanLocalAgents')).toHaveLength(1)
  expect(req.mock.calls.map(([method]) => method)).not.toContain('saveLaunchProfile')
})

it('keeps manual addition available after a failed scan and retries on rescan', async () => {
  let fail = true
  const req = vi.fn(async (method: string, input?: unknown) => {
    if (method === 'listLaunchProfiles') return []
    if (method === 'scanLocalAgents' && fail) throw new Error('扫描失败')
    return request(method, input)
  })
  await act(async () => root.render(createElement(LocalAgents, { api: { request: req } as unknown as DesktopApi, active: true, employees, refresh })))
  expect(findButton('手动添加')?.disabled).toBe(false)
  expect(host.textContent).toContain('可重新扫描或手动添加')
  fail = false
  await click('扫描本机 Agent')
  expect(findButton('我的 ACP 配置')).toBeDefined()
})

it('prefers the native install for each login and preserves standalone bridges and custom profiles', () => {
  const native: DetectedLocalAgent = { candidateId: 'cli', name: 'Codex', executable: '/global/codex', protocol: 'codex-app-server', availability: 'available', localConfigId: 'login' }
  const bridge: DetectedLocalAgent = { ...native, candidateId: 'bridge', name: 'Codex ACP', executable: '/global/codex-acp', protocol: 'acp' }
  const other = { ...bridge, candidateId: 'second', localConfigId: 'second-login' }
  const managed = { ...profile, protocol: native.protocol, executable: '/managed/codex', localConfigId: native.localConfigId }
  expect(availableAgentCandidates([], [bridge, native, other])).toEqual([native, other])
  expect(availableAgentCandidates([managed], [bridge, native, other])).toEqual([other])
  expect(availableAgentCandidates([{ ...managed, useExistingLogin: false }], [bridge, native])).toEqual([native])
  expect(availableAgentCandidates([], [bridge])).toEqual([bridge])
})


it('shows the configured default Pi once after an upgrade and keeps distinct plugin configurations', () => {
  const plugin = { pluginId: 'boai.runtime.pi', providerId: 'pi', packageHash: 'hash' }
  const pi: DetectedLocalAgent = { candidateId: 'pi', executable: '/global/pi', name: 'Pi', protocol: 'runtime-plugin', availability: 'available', runtimePlugin: plugin }
  const managed: LaunchProfile = { ...profile, name: 'Pi', executable: '/managed/pi', protocol: 'runtime-plugin', runtimePlugin: plugin }
  expect(availableAgentCandidates([managed], [pi])).toEqual([])
  expect(availableAgentCandidates([{ ...managed, disabled: true }], [pi])).toEqual([])
  const upgraded = { ...managed, disabled: true as const, runtimePlugin: { ...plugin, packageHash: 'new-build' } }
  expect(availableAgentCandidates([upgraded], [pi])).toEqual([])
  for (const distinct of [
    { ...managed, useExistingLogin: false },
    { ...managed, args: ['--profile', 'work'] },
    { ...managed, runtimePlugin: { ...plugin, config: { account: 'work' } } },
    { ...managed, runtimePlugin: { ...plugin, pluginId: 'another.plugin' } },
  ]) expect(availableAgentCandidates([distinct], [pi])).toEqual([pi])
})

it('offers the exact saved profile update from the provider menu', async () => {
  const offer = { profileId: profile.id, profileRevision: 1, name: profile.name, currentVersion: '2.0.0', latestVersion: '2.1.0' }
  const notifications = {
    snapshot: async () => ({ items: [], pendingIds: [], agentUpdates: [], revision: 1, checking: false }),
    read: vi.fn(), installAgentUpdate: vi.fn(), checkAgentUpdate: vi.fn().mockResolvedValue(offer),
  }
  const desktop = { ...api, notifications, subscribe: () => () => {} }
  const toast = vi.spyOn(notify, 'message')
  try {
    await act(async () => root.render(createElement(DesktopNotificationProvider, { api: desktop, onOpen: vi.fn(),
      children: createElement(LocalAgents, { api: desktop, active: true, employees, refresh }) })))
    await click('管理 我的 Claude')
    const item = [...document.querySelectorAll<HTMLElement>('[role=menuitem]')].find(element => element.textContent === '检查更新')!
    await act(async () => item.click())
    expect(notifications.checkAgentUpdate).toHaveBeenCalledWith(profile.id)
    expect(toast).toHaveBeenCalledWith('我的 Claude 有可用更新', expect.objectContaining({ id: 'agent:a:2.1.0' }))
    expect(notifications.installAgentUpdate).not.toHaveBeenCalled()
  } finally { toast.mockRestore(); notify.dismiss('agent:a:2.1.0') }
})
