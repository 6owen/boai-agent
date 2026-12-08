// @vitest-environment jsdom
/*
 * [INPUT]: 本机启动配置、扫描候选、员工和隔离的 DesktopApi。
 * [OUTPUT]: 验证 API 与本机 Agent 的入口隔离、按需发现和按 ID 定位/编辑配置。
 * [POS]: 设置组件交互回归。
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { DigitalAgent, LaunchProfile } from '@boai/shared/domain'
import type { DesktopApi } from '@boai/shared/ipc'
import { LocalAgents } from '../apps/electron/src/renderer/pages/settings/local-agents'
import { ConnectionSettings } from '../apps/electron/src/renderer/pages/settings/connections'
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
let host: HTMLDivElement, root: Root
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.clearAllMocks()
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals() })
const findButton = (label: string) => Array.from(document.querySelectorAll('button')).find(button => (button.getAttribute('aria-label') || button.textContent) === label)
async function click(label: string) {
  const button = findButton(label)
  expect(button, label).toBeTruthy()
  await act(async () => button!.click())
}
const renderAgents = () => act(async () => root.render(createElement(LocalAgents, { active: true, api, employees, refresh })))

it('opens independent settings and keeps model API rows and local discovery apart', async () => {
  expect(configurationSettingsShortcuts.filter(item => ['模型连接', '本机 Agent'].includes(item.label)).map(item => item.id)).toEqual(['connections', 'local-agents'])
  await act(async () => root.render(createElement(ConnectionSettings, { api, connections: [], refresh })))
  expect(host.textContent).toContain('添加连接')
  expect(host.textContent).not.toContain('在本机发现')
  expect(request).not.toHaveBeenCalled()
  await renderAgents()
  expect(host.textContent).toContain('我的 Claude')
  expect(host.textContent).not.toContain('添加连接')
  expect(request.mock.calls.map(([method]) => method)).toEqual(['listLaunchProfiles', 'scanLocalAgents'])
  expect(findButton('我的 ACP 配置')).toBeDefined()
  await click('扫描本机 Agent')
  expect(findButton('Claude 配置')).toBeUndefined()
  expect(findButton('未接入 配置')?.disabled).toBe(true)
  expect(host.textContent).not.toContain('隔离的 API 配置')
  await click('我的 ACP 配置')
  expect(request).toHaveBeenCalledWith('prepareDetectedLocalAgent', { candidateId: '2', global: true })
  expect(host.querySelector('[aria-current=page]')?.textContent).toBe('我的 ACP')
  expect(findButton('重新连接')).toBeUndefined()
  await click('添加配置')
  expect(document.querySelector('[role=dialog]')?.textContent).toContain('配置本机 Agent')
  expect(request.mock.calls.map(([method]) => method)).not.toContain('saveLaunchProfile')
})

it('opens the exact runtime and lists only employees bound to it', async () => {
  await renderAgents(); await click('管理 我的 Claude')
  expect(request).toHaveBeenCalledWith('getLaunchProfileStatus', { id: 'a' })
  const breadcrumb = host.querySelector('header nav[aria-label="本机 Agent 导航"]')
  expect(breadcrumb?.querySelector('[aria-current="page"]')?.textContent).toBe(profile.name)
  expect(breadcrumb?.querySelector('button')?.textContent).toBe('本机 Agent')
  for (const label of [profile.executable, '程序可用', '使用本机已有配置', '写手']) expect(host.textContent).toContain(label)
  expect(host.textContent).not.toContain('另一个员工')
  await click('重新连接')
  expect(request).toHaveBeenCalledWith('openLocalAgentLogin', { id: 'a', expectedRevision: 1 })
  await click('测试连接')
  expect(request).toHaveBeenCalledWith('testLaunchProfile', { id: 'a' })
  await click('返回本机 Agent')
  expect(findButton('手动添加')).toBeDefined()
  await click('手动添加')
  expect(document.querySelector('[role=dialog]')?.textContent).toContain('手动添加 Agent')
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
  await click('我的 ACP 配置'); await click('添加配置')
  expect(saved).toBe(false)
  await click('保存')
  expect(savingApi.request).toHaveBeenCalledWith('saveLaunchProfile', expect.objectContaining({ protocol: 'acp', executable: '/bin/native', hostAccessAcknowledged: true }))
  expect(refresh).toHaveBeenCalledTimes(1)
  expect(host.querySelector('[aria-current=page]')?.textContent).toBe('我的 ACP')
  await click('返回本机 Agent')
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
  await click('Pi 配置')
  expect(host.textContent).toContain('在 Pi 终端输入 /login')
  expect(req.mock.calls.map(([method]) => method)).not.toContain('openLocalAgentLogin')
  await click('重新连接')
  expect(req).toHaveBeenCalledWith('openLocalAgentLogin', { candidateId: 'pi-found' })
  await click('返回本机 Agent')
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
