// @vitest-environment jsdom
/*
 * [INPUT]: Desktop notice snapshots and the production Sonner and notification provider.
 * [OUTPUT]: Top-right placement, one delivery per live notice, exact action target, stale snapshot protection and teardown.
 * [POS]: Renderer notification regression without a desktop window.
 * [PROTOCOL]: Update Header and tests/.folder.md when changed.
 */
import { act, createElement, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import type { AppEvent, DesktopApi } from '../packages/shared/src/ipc'
import type { AgentUpdate, DesktopNotice, NotificationSnapshot } from '../packages/shared/src/ipc/notifications'
import { DesktopNotificationProvider } from '../apps/electron/src/renderer/components/app-shell/notification-center'
import { Toaster } from '../apps/electron/src/renderer/components/ui/sonner'

it('dispatches live notices once in the top right and opens the original target', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const listeners = new Set<(event: AppEvent) => void>()
  const read = vi.fn<NonNullable<DesktopApi['notifications']>['read']>().mockResolvedValue(undefined)
  const open = vi.fn()
  const task: DesktopNotice = {
    id: 'task:run-1', title: '天气助手 的任务待确认', level: 'success', createdAt: '2026-11-26T02:00:00.000Z', read: false,
    target: { kind: 'employee-task', employeeId: 'weather', taskId: 'today' },
  }
  const historical = { ...task, id: 'task:archived', title: '上一次任务结果' }
  const state: NotificationSnapshot = { revision: 1, items: [historical], pendingIds: [], agentUpdates: [], checking: false }
  let resolveSnapshot!: (value: NotificationSnapshot) => void
  const api = {
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener) } },
    notifications: { snapshot: () => new Promise(resolve => { resolveSnapshot = resolve }), read, checkAgentUpdate: vi.fn(), installAgentUpdate: vi.fn() },
  } satisfies Pick<DesktopApi, 'subscribe' | 'notifications'>
  const emit = (next: NotificationSnapshot) => { for (const listener of listeners) listener({ type: 'notifications:changed', state: next }) }
  const toastElements = '[data-sonner-toaster][data-x-position=right][data-y-position=top] [data-sonner-toast]'
  try {
    await act(async () => root.render(createElement(StrictMode, null,
      createElement(Toaster, { theme: 'light' }),
      createElement(DesktopNotificationProvider, { api, onOpen: open, children: null }),
    )))
    expect(listeners.size).toBe(1)
    const live = { ...state, revision: 2, items: [task, historical], pendingIds: [task.id] }
    await act(async () => {
      emit(live)
      emit({ ...live, revision: 3 })
      resolveSnapshot(state)
      await vi.advanceTimersByTimeAsync(500)
    })
    expect(read.mock.calls).toEqual([[[task.id]]])
    const toasts = document.querySelectorAll(toastElements)
    expect(toasts).toHaveLength(1)
    expect(toasts[0].textContent).toContain(task.title)
    expect(toasts[0].querySelector('[data-description]')).toBeNull()
    expect(document.body.textContent).not.toContain(historical.title)
    await act(async () => toasts[0].querySelector<HTMLButtonElement>('[data-action]')!.click())
    expect(open).toHaveBeenCalledWith(task.target)
    const nextTask = { ...task, id: 'task:run-2', title: '天气助手 的任务有新结果' }
    const update: DesktopNotice = { ...task, id: 'app:1.0.1', title: 'BoAI 应用可更新', detail: 'v1.0.1', level: 'info', target: { kind: 'app-update' } }
    await act(async () => {
      emit({ ...state, revision: 4, items: [update, nextTask, task, historical], pendingIds: [nextTask.id, update.id] })
      await vi.advanceTimersByTimeAsync(500)
    })
    expect(read.mock.calls[1]).toEqual([[nextTask.id, update.id]])
    expect(document.body.textContent).toContain(nextTask.title)
    expect(document.body.textContent).toContain(update.title)
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  }
  expect(listeners.size).toBe(0)
})

it('keeps the same CLI card through download, configuration, failure, retry and success', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const offer: AgentUpdate = { profileId: 'codex-default', profileRevision: 4, name: 'Codex', currentVersion: '0.170.0', latestVersion: '0.175.0' }
  const notice: DesktopNotice = { id: 'agent:codex-default:0.175.0', title: 'Codex 可更新', read: false, createdAt: '2026-12-09T00:00:00Z', target: { kind: 'agent-update', profileId: offer.profileId } }
  let send!: (event: AppEvent) => void
  let revision = 0
  const snapshot = (item: AgentUpdate): NotificationSnapshot => ({
    revision: ++revision, checking: false, items: item.latestVersion ? [notice] : [], pendingIds: revision === 1 ? [notice.id] : [], agentUpdates: [item],
  })
  const install = vi.fn().mockResolvedValue(undefined)
  const api: Pick<DesktopApi, 'subscribe' | 'notifications'> = {
    subscribe: callback => { send = callback; return () => {} },
    notifications: { snapshot: async () => snapshot(offer), read: vi.fn().mockResolvedValue(undefined), checkAgentUpdate: vi.fn(), installAgentUpdate: install },
  }
  const emit = async (item: AgentUpdate) => act(async () => {
    send({ type: 'notifications:changed', state: snapshot(item) })
    await vi.advanceTimersByTimeAsync(50)
  })
  const card = () => document.querySelector<HTMLElement>('.agent-update-toast')!
  try {
    await act(async () => root.render(createElement('div', null, createElement(Toaster),
      createElement(DesktopNotificationProvider, { api, onOpen: vi.fn(), children: null }))))
    await act(async () => vi.advanceTimersByTimeAsync(450))
    const original = card()
    expect(original.textContent).toContain('Codex 有可用更新')
    expect(original.textContent).toContain('v0.170.0 → v0.175.0')
    await act(async () => original.querySelector<HTMLButtonElement>('.agent-update-action')!.click())
    expect(install).toHaveBeenCalledWith({ profileId: offer.profileId, profileRevision: 4, version: '0.175.0' })
    await emit({ ...offer, phase: 'installing', downloadPercent: 66 })
    expect(card()).toBe(original)
    expect(card().textContent).toContain('正在更新 Codex')
    expect(card().textContent).toContain('66%')
    expect(card().querySelector('[role=progressbar]')?.getAttribute('aria-valuenow')).toBe('66')
    await emit({ ...offer, phase: 'verifying', downloadPercent: 100 })
    expect(card().textContent).toContain('配置中')
    expect(card().textContent).not.toContain('%')
    expect(card().querySelector('[role=progressbar]')?.hasAttribute('aria-valuenow')).toBe(false)
    await emit({ ...offer, phase: 'failed', error: '版本核验失败' })
    expect(card().textContent).toContain('版本核验失败')
    await act(async () => card().querySelector<HTMLButtonElement>('.agent-update-action')!.click())
    expect(install).toHaveBeenCalledTimes(2)
    await emit({ ...offer, phase: 'verifying' })
    await emit({ ...offer, currentVersion: '0.175.0', profileRevision: 5, latestVersion: undefined })
    expect(card()).toBe(original)
    expect(card().textContent).toContain('Codex 已更新')
    expect(card().querySelector('[role=progressbar]')).toBeNull()
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  }
})

it('lets the user close a running update without reopening on subsequent progress', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  let send!: (event: AppEvent) => void
  const item: AgentUpdate = { profileId: 'quiet', profileRevision: 1, name: 'Pi', currentVersion: '1.3.0', latestVersion: '1.8.0', phase: 'installing' }
  const state: NotificationSnapshot = { revision: 1, items: [], pendingIds: [], agentUpdates: [item], checking: false }
  const api: Pick<DesktopApi, 'subscribe' | 'notifications'> = {
    subscribe: callback => { send = callback; return () => {} },
    notifications: { snapshot: async () => state, read: vi.fn(), checkAgentUpdate: vi.fn(), installAgentUpdate: vi.fn() },
  }
  try {
    await act(async () => root.render(createElement('div', null, createElement(Toaster),
      createElement(DesktopNotificationProvider, { api, onOpen: vi.fn(), children: null }))))
    await act(async () => vi.advanceTimersByTimeAsync(500))
    const card = () => [...document.querySelectorAll('.agent-update-toast')].find(node => node.textContent?.includes('正在更新 Pi'))
    await act(async () => card()!.querySelector<HTMLButtonElement>('[data-close-button]')!.click())
    await act(async () => vi.advanceTimersByTimeAsync(500))
    await act(async () => {
      send({ type: 'notifications:changed', state: { ...state, revision: 2, agentUpdates: [{ ...item, phase: 'verifying' }] } })
      await vi.advanceTimersByTimeAsync(500)
    })
    expect(card()).toBeUndefined()
    expect(api.notifications?.installAgentUpdate).not.toHaveBeenCalled()
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  }
})
