// @vitest-environment jsdom
/*
 * [OUTPUT]: 行和右箭头定位同一消息，未发送时无箭头。弹窗按任务 ID 折叠，卡片、检索和分页沿用原记录。
 * [OUTPUT]: 执行记录回归仅显示本次员工和时间，覆盖原执行员工和旧会话补足的两种来源。
 * [OUTPUT]: 左上角双栏弹窗恢复默认折叠、选择详情及删除后清空右侧。
 * [OUTPUT]: 2026-11-27 验证列表只做会话定位，跳过记录静态展示原因。
 * [OUTPUT]: 2026-11-27 验证记录行定位原会话、无会话详情及独立日志删除。
 * [OUTPUT]: 2026-11-17固定检索/全局清空工具栏与ScrollArea；记录无前置图标且仅时间，全局清空冻结全部分页并保留在途记录。
 * [OUTPUT]: 2026-11-17Dialog分组默认收起且不渲染搜索/Tabs，展开选择/再次收起仍固定原记录身份。
 * [OUTPUT]: 覆盖Dialog左侧状态分组、折叠与固定记录选择，无执行副作用。
 * [OUTPUT]: 从具备可访问名称的图标触发全部清空，覆盖分页冻结/确认取消/重复提交、活动保留、部分失败及隐藏停发；不删除用户数据。
 * [OUTPUT]: 删除Popover须明确确认，取消不提交；运行中禁删、失败仅Sonner、迟到列表不能恢复已删行。
 * [INPUT]: 生产AutomationHistory、可控历史请求与连续changed事件。
 * [OUTPUT]: 执行期间后台刷新不增删加载/空态行、不卸载已有记录；首次加载及隐藏停读保持。
 * [POS]: 定时任务列表布局稳定性的React组件回归，不启动Electron或调用模型。
 * [PROTOCOL]: 修改同步Header和tests/.folder.md。
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { AutomationHistoryPage, Snapshot } from '../packages/shared/src/domain'
import type { DesktopApi } from '../packages/shared/src/ipc'
import { AutomationHistory } from '../apps/electron/src/renderer/pages/schedules/automation-history-list'
import { AutomationHistoryDialog } from '../apps/electron/src/renderer/pages/schedules/automation-history-dialog'
import { toast } from 'sonner'

let host: HTMLDivElement, root: Root
let pending: Array<(page: AutomationHistoryPage) => void>
let listeners: Set<Parameters<DesktopApi['subscribe']>[0]>
let api: DesktopApi
const record = { id: 'occurrence', automationId: 'weather', name: '每日天气预报', startedAt: '2026-10-17T05:29:06Z', scheduledFor: '2026-10-17T05:28:00Z', source: 'manual', status: 'running', deliveryStatus: 'pending', conversationId: 'task-chat' } as AutomationHistoryPage['occurrences'][number]

const historySnapshot = {
  agents: [{ id: 'researcher', name: '研究员' }, { id: 'prior-employee', name: '原执行员工' }],
  conversations: [{ id: 'task-chat', agentIds: ['researcher'] }],
} as Pick<Snapshot, 'agents' | 'conversations'>

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  Element.prototype.getAnimations = () => []
  pending = []; listeners = new Set()
  api = {
    request: vi.fn((method: string) => {
      if (method !== 'listAutomationHistory') throw new Error(`Unexpected request: ${method}`)
      return new Promise<AutomationHistoryPage>(resolve => pending.push(resolve))
    }),
    subscribe: listener => { listeners.add(listener); return () => { listeners.delete(listener) } },
  } as DesktopApi
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.useRealTimers(); vi.unstubAllGlobals() })

async function render(active = true) { await act(async () => root.render(createElement(AutomationHistory, { api, snapshot: historySnapshot, active, automationId: 'plan' }))) }
async function resolve(page: AutomationHistoryPage) { await act(async () => pending.shift()!(page)) }
async function change() {
  await act(async () => {
    for (const listener of listeners) listener({ type: 'changed', conversationId: 'task-chat' })
    await vi.advanceTimersByTimeAsync(100)
  })
}

test('running updates refresh existing rows without inserting a loading row into the layout', async () => {
  await render()
  expect(host.querySelector('[role=status]')).not.toBeNull()
  await resolve({ occurrences: [record] })
  const row = host.querySelector('[data-occurrence-id]')
  expect(row).not.toBeNull()
  for (let count = 0; count < 3; count++) {
    await change()
    expect(pending).toHaveLength(1)
    expect(host.querySelector('[role=status]'), '后台刷新不能反复向页面插入加载行').toBeNull()
    expect(host.querySelector('[data-occurrence-id]')).toBe(row)
    await resolve({ occurrences: [{ ...record, status: count === 2 ? 'completed' : 'running' }] })
    expect(host.querySelector('[data-occurrence-id]')).toBe(row)
  }
  expect(row!.textContent).toBe(`研究员${new Date(record.scheduledFor).toLocaleString('zh-CN', { hour12: false })}`)
  expect(row!.querySelector('time')?.dateTime).toBe(record.scheduledFor)
  await render(false)
  await change()
  expect(pending).toHaveLength(0)
  await render()
  expect(host.querySelector('[role=status]')).toBeNull()
  expect(host.querySelector('[data-occurrence-id]')).toBe(row)
  await resolve({ occurrences: [record] })
})

test('an already loaded empty list does not alternate between empty and loading on each update', async () => {
  await render(); await resolve({ occurrences: [] })
  const empty = host.querySelector('.field-hint')
  expect(empty?.textContent).toBe('暂无执行记录')
  await change()
  expect(host.querySelector('[role=status]')).toBeNull()
  expect(host.querySelector('.field-hint')).toBe(empty)
  await resolve({ occurrences: [record] })
  expect(host.querySelector('[data-occurrence-id]')).not.toBeNull()
  expect(host.querySelector('.field-hint')).toBeNull()
})

const button = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === label)!
const clearAllButton = () => host.querySelector<HTMLButtonElement>('button[aria-label="全部清空"]')!
test('opens the exact message on delivery and shows a reason for skipped records', async () => {
  const onConversation = vi.fn()
  await act(async () => root.render(createElement(AutomationHistory, {
    api, active: true, snapshot: historySnapshot, onConversation,
  })))
  await resolve({ occurrences: [
    { ...record, conversationId: 'task-chat', messageId: 'original-trigger', status: 'queued',
      plan: { owner: { kind: 'employee', employeeId: 'prior-employee' }, employeeIds: ['prior-employee'] } },
    { ...record, id: 'skipped', conversationId: 'task-chat', status: 'skipped', reason: '任务已暂停' },
    { ...record, id: 'changed', source: 'schedule', status: 'skipped', attentionReason: 'authorization',
      plan: { owner: { kind: 'employee', employeeId: 'prior-employee' }, employeeIds: ['prior-employee'] },
      reason: '执行配置或权限已变更，请点击「立即运行」核对' },
  ] })
  const date = new Date(record.scheduledFor).toLocaleString('zh-CN', { hour12: false })
  const linked = host.querySelector<HTMLButtonElement>(`button[data-occurrence-id="${record.id}"]`)!
  expect(linked.textContent).toBe(`原执行员工${date}`)
  expect(linked.querySelector('time')?.dateTime).toBe(record.scheduledFor)
  expect(host.querySelector('[data-occurrence-id="skipped"]')?.textContent).toBe(`研究员${date}已跳过 · 任务已暂停`)
  expect(host.querySelector('button[data-occurrence-id="skipped"]')).toBeNull()
  expect(host.querySelector('[data-occurrence-id="changed"]')?.textContent).toContain('已跳过 · 当时的执行设置未通过核对')
  expect(host.querySelector('.automation-record-detail')).toBeNull()
  await act(async () => linked.click())
  expect(onConversation).toHaveBeenCalledExactlyOnceWith('task-chat', 'original-trigger')
  const arrow = linked.parentElement!.querySelector<HTMLButtonElement>('.automation-record-open')!
  expect(host.querySelectorAll('.automation-record-open')).toHaveLength(1)
  expect(arrow.previousElementSibling?.classList.contains('automation-record-delete')).toBe(true)
  expect(arrow.querySelector('.i-carbon-arrow-right')).not.toBeNull()
  await act(async () => arrow.click())
  expect(onConversation.mock.calls).toEqual([['task-chat', 'original-trigger'], ['task-chat', 'original-trigger']])
})

test('requires confirmation, sends the frozen record version and removes a deleted row', async () => {
  await render(); await resolve({ occurrences: [{ ...record, status: 'completed', stateVersion: 7 }] })
  const request = vi.mocked(api.request)
  request.mockImplementation(async method => { if (method === 'deleteAutomationOccurrence') return undefined; return { occurrences: [{ ...record, status: 'completed', stateVersion: 7 }] } as never })
  const open = () => host.querySelector<HTMLButtonElement>('[aria-label="删除执行记录 每日天气预报"]')!
  await act(async () => open().click())
  expect(document.body.textContent).toContain('删除这条执行记录？')
  expect(request).not.toHaveBeenCalledWith('deleteAutomationOccurrence', expect.anything())
  await act(async () => button('取消').click())
  expect(request).not.toHaveBeenCalledWith('deleteAutomationOccurrence', expect.anything())
  await act(async () => open().click())
  request.mockImplementation(async method => { if (method === 'deleteAutomationOccurrence') return undefined; return { occurrences: [{ ...record, status: 'completed', stateVersion: 8 }] } as never })
  await change()
  await act(async () => button('确认删除').click())
  expect(request).toHaveBeenCalledWith('deleteAutomationOccurrence', { id: record.id, expectedVersion: 7 })
  // Even a stale fetch returning the deleted row must not restore it.
  expect(host.querySelector('[data-occurrence-id]')).toBeNull()
})

test('disables deletion while active and retains the row with Sonner feedback on cleanup failure', async () => {
  await render(); await resolve({ occurrences: [record] })
  const remove = () => host.querySelector<HTMLButtonElement>('[aria-label="删除执行记录 每日天气预报"]')!
  expect(remove().disabled).toBe(true)
  await change(); await resolve({ occurrences: [{ ...record, status: 'completed', stateVersion: 8 }] })
  const error = vi.spyOn(toast, 'error').mockImplementation(() => 'error')
  vi.mocked(api.request).mockRejectedValue(new Error('文件已外部修改'))
  await act(async () => remove().click())
  await act(async () => button('确认删除').click())
  expect(error).toHaveBeenCalledWith('文件已外部修改')
  expect(host.querySelector('[data-occurrence-id]')).not.toBeNull()
  expect(document.querySelector('[role=alert]')).toBeNull()
  expect(document.body.textContent).not.toContain('文件已外部修改')
  error.mockRestore()
})

test('clear all freezes every page before deletion, skips ongoing records and does not sweep newly arriving runs', async () => {
  const first = { ...record, status: 'completed' as const, stateVersion: 7 }
  const older = { ...first, id: 'older', stateVersion: 3 }
  const running = { ...record, id: 'running' }, arriving = { ...first, id: 'new' }
  await render(); await resolve({ occurrences: [first, running] })
  const request = vi.mocked(api.request), success = vi.spyOn(toast, 'success').mockImplementation(() => 'success')
  expect(clearAllButton().textContent).toBe('')
  expect(clearAllButton().dataset.size).toBe('icon-sm')
  expect(clearAllButton().querySelector('.i-carbon-erase')).not.toBeNull()
  await act(async () => clearAllButton().click())
  expect(document.body.textContent).toContain('清空当前任务的执行记录？')
  await act(async () => button('取消').click())
  expect(request.mock.calls.filter(([method]) => method === 'deleteAutomationOccurrence')).toHaveLength(0)
  let finishSecondPage!: (page: AutomationHistoryPage) => void
  const cursor = { startedAt: record.startedAt, id: record.id }
  request.mockImplementation(async (method, input) => {
    if (method === 'deleteAutomationOccurrence') return undefined as never
    const query = input as { limit?: number; before?: unknown }
    if (query.limit !== 100) return { occurrences: [arriving, first, running] } as never
    if (!query.before) return { occurrences: [first, running], nextCursor: cursor } as never
    return new Promise<AutomationHistoryPage>(resolve => { finishSecondPage = resolve }) as never
  })
  await act(async () => clearAllButton().click())
  await act(async () => { const confirm = button('确认清空'); confirm.click(); confirm.click() })
  expect(request.mock.calls.filter(([method]) => method === 'deleteAutomationOccurrence')).toHaveLength(0)
  expect(request.mock.calls.filter(([method, input]) => method === 'listAutomationHistory' && (input as { limit?: number }).limit === 100)).toEqual([
    ['listAutomationHistory', { automationId: 'plan', limit: 100, before: undefined }],
    ['listAutomationHistory', { automationId: 'plan', limit: 100, before: cursor }],
  ])
  await act(async () => finishSecondPage({ occurrences: [older] }))
  expect(request.mock.calls.filter(([method]) => method === 'deleteAutomationOccurrence')).toEqual([
    ['deleteAutomationOccurrence', { id: first.id, expectedVersion: 7 }],
    ['deleteAutomationOccurrence', { id: older.id, expectedVersion: 3 }],
  ])
  expect([...host.querySelectorAll('[data-occurrence-id]')].map(row => row.getAttribute('data-occurrence-id'))).toEqual(['new', 'running'])
  expect(success).toHaveBeenCalledWith('已清空 2 条执行记录')
  success.mockRestore()
})

test('clear all preserves failed rows and reports partial cleanup through Sonner', async () => {
  const rows = [record.id, 'older'].map(id => ({ ...record, id, status: 'completed' as const, stateVersion: 7 }))
  await render(); await resolve({ occurrences: rows })
  const error = vi.spyOn(toast, 'error').mockImplementation(() => 'error')
  vi.mocked(api.request).mockImplementation(async (method, input) => {
    if (method === 'deleteAutomationOccurrence') {
      if ((input as { id: string }).id === record.id) throw new Error('文件已外部修改')
      return undefined as never
    }
    return { occurrences: rows } as never
  })
  await act(async () => clearAllButton().click())
  await act(async () => button('确认清空').click())
  expect([...host.querySelectorAll('[data-occurrence-id]')].map(row => row.getAttribute('data-occurrence-id'))).toEqual([record.id])
  expect(error).toHaveBeenCalledWith('已删除 1 条，1 条未能删除：文件已外部修改')
  expect(document.body.textContent).not.toContain('文件已外部修改')
  error.mockRestore()
})

test('clear all does not mutate any record when a later history page fails', async () => {
  await render(); await resolve({ occurrences: [{ ...record, status: 'completed', stateVersion: 7 }] })
  const request = vi.mocked(api.request), error = vi.spyOn(toast, 'error').mockImplementation(() => 'error')
  request.mockImplementation(async (_method, input) => {
    if ((input as { before?: unknown }).before) throw new Error('历史读取失败')
    return { occurrences: [{ ...record, status: 'completed', stateVersion: 7 }], nextCursor: { startedAt: record.startedAt, id: record.id } } as never
  })
  await act(async () => clearAllButton().click())
  await act(async () => button('确认清空').click())
  expect(request.mock.calls.filter(([method]) => method === 'deleteAutomationOccurrence')).toHaveLength(0)
  expect(host.querySelector('[data-occurrence-id]')).not.toBeNull()
  expect(error).toHaveBeenCalledWith('历史读取失败')
  error.mockRestore()
})

test('hiding the task during a clear stops unsent deletion requests', async () => {
  await render(); await resolve({ occurrences: [{ ...record, status: 'completed', stateVersion: 7 }] })
  await act(async () => clearAllButton().click())
  await act(async () => button('确认清空').click())
  expect(pending).toHaveLength(1)
  await render(false)
  await resolve({ occurrences: [{ ...record, status: 'completed', stateVersion: 7 }] })
  expect(vi.mocked(api.request).mock.calls.filter(([method]) => method === 'deleteAutomationOccurrence')).toHaveLength(0)
})

test('the history dialog groups times by task, keeps selection on collapse and opens the original message from its card', async () => {
  const done = { ...record, id: 'done', status: 'completed' as const, runIds: [], conversationId: 'task-chat', messageId: 'trigger' }
  const failed = { ...done, id: 'failed', automationId: 'news', name: '每日新闻', status: 'failed' as const, messageId: undefined, reason: '未配置模型' }
  const request = vi.mocked(api.request)
  const list = request.getMockImplementation()!
  request.mockImplementation(async (method, input) => method === 'getAutomationOccurrence' ? ((input as { id: string }).id === failed.id ? failed : done) as never : list(method, input))
  const navigateMessage = vi.fn()
  await act(async () => root.render(createElement(AutomationHistoryDialog, {
    api, active: true, snapshot: historySnapshot as Snapshot, onClose() {}, onConversation: navigateMessage,
  })))
  await resolve({ occurrences: [record, done, failed] })
  const dialog = document.querySelector('[role="dialog"][aria-label="执行记录"]')!
  expect(document.getElementById(dialog.getAttribute('aria-labelledby')!)?.textContent).toBe('执行记录')
  const sidebar = dialog.querySelector('[aria-label="执行记录列表"]')!
  const details = dialog.querySelector('.contact-manager-main')!
  expect(dialog.querySelector('[role="separator"][aria-label="调整执行记录列表宽度"]')).not.toBeNull()
  expect(sidebar.querySelector('input[aria-label="搜索执行记录"]')).not.toBeNull()
  expect(sidebar.querySelector('[aria-label="清空记录"]')).not.toBeNull()
  expect(sidebar.querySelector('[data-slot="scroll-area-viewport"]')).not.toBeNull()
  expect(sidebar.querySelector('[aria-label="执行记录筛选"]')).toBeNull()
  expect(sidebar.querySelector('[role=tablist]')).toBeNull()
  expect(sidebar.querySelectorAll('[data-occurrence-id]')).toHaveLength(3)
  expect(details.textContent).toContain('选择一条执行记录')
  expect(request.mock.calls.every(([method]) => method === 'listAutomationHistory')).toBe(true)

  const headings = sidebar.querySelectorAll<HTMLButtonElement>('.contact-manager-filter-heading')
  expect([...headings].map(b => b.textContent)).toEqual([record.name, failed.name])
  expect(headings[0].getAttribute('aria-expanded')).toBe('true')
  expect(sidebar.querySelectorAll('[role=group][aria-label="每日天气预报"] [data-occurrence-id]')).toHaveLength(2)
  expect(sidebar.querySelector('.automation-record-open')).toBeNull()
  const row = sidebar.querySelector<HTMLButtonElement>('button[data-occurrence-id=done]')!
  expect(row.querySelector('.skill-list-icon')).toBeNull()
  expect(row.textContent).not.toContain(done.name)
  expect(row.querySelector('.conversation-preview')?.textContent).toBe(new Date(record.scheduledFor).toLocaleString('zh-CN', { hour12: false }))
  expect(row.querySelector('time')?.getAttribute('datetime')).toBe(record.scheduledFor)
  expect(sidebar.querySelector('button[data-occurrence-id=failed]')).not.toBeNull()

  await act(async () => row.click())
  expect(row.getAttribute('aria-pressed')).toBe('true')
  expect(request).toHaveBeenCalledWith('getAutomationOccurrence', { id: done.id })
  expect(details.querySelector('[data-occurrence-detail-id="done"]')?.textContent).toContain('研究员')
  const fields = () => [...details.querySelectorAll('.automation-details .automation-detail-row dt')].map(el => el.textContent)
  expect(fields()).toEqual(['定时任务', '触发时间', '执行员工'])
  expect(details.querySelector('time')?.dateTime).toBe(done.scheduledFor)
  expect(details.textContent).not.toMatch(/尚待交付|运行结果|停止本次执行/)
  await act(async () => headings[0].click())
  expect(headings[0].getAttribute('aria-expanded')).toBe('false')
  expect(headings[1].getAttribute('aria-expanded')).toBe('true')
  expect(details.querySelector('[data-occurrence-detail-id="done"]')).not.toBeNull()
  await act(async () => headings[0].click())
  expect(sidebar.querySelector('[data-occurrence-id="done"]')?.getAttribute('aria-pressed')).toBe('true')
  expect(request.mock.calls.filter(([method]) => method === 'listAutomationHistory')).toHaveLength(1)
  await act(async () => [...details.querySelectorAll('button')].find(button => button.textContent === '打开会话')!.click())
  expect(navigateMessage).toHaveBeenCalledWith('task-chat', 'trigger', expect.any(Function))
  await act(async () => {
    for (const listener of listeners) listener({ type: 'automation:history-deleted', occurrenceId: done.id })
  })
  expect(sidebar.querySelector('[data-occurrence-id="done"]')).toBeNull()
  expect(details.textContent).toContain('选择一条执行记录')
  await act(async () => sidebar.querySelector<HTMLButtonElement>('[data-occurrence-id=failed]')!.click())
  expect(fields()).toEqual(['定时任务', '触发时间', '执行员工', '执行情况'])
  expect(details.textContent).toContain('失败 · 未配置模型')
  expect(details.textContent).not.toContain('打开会话')
})

test('paging keeps distinct same-name tasks and merges older names under the original task ID', async () => {
  await act(async () => root.render(createElement(AutomationHistory, { api, snapshot: historySnapshot, active: true, onOccurrence: vi.fn() })))
  const sameName = { ...record, id: 'another', automationId: 'other-weather' }
  const page = { occurrences: [record, sameName], nextCursor: { startedAt: sameName.startedAt, id: sameName.id } }
  await resolve(page)
  const groups = () => [...host.querySelectorAll<HTMLButtonElement>('.contact-manager-filter-heading')]
  expect(groups().map(b => b.textContent)).toEqual([record.name, record.name])
  await act(async () => groups()[1].click())
  await act(async () => button('加载更早记录').click())
  await resolve(page)
  await resolve({ occurrences: [{ ...record, id: 'older', name: '改名前的任务名' }] })
  expect(groups()).toHaveLength(2)
  expect(groups()[1].getAttribute('aria-expanded')).toBe('false')
  const firstGroup = host.querySelector('.automation-record-list [role=group]')!
  expect([...firstGroup.querySelectorAll('[data-occurrence-id]')].map(row => row.getAttribute('data-occurrence-id'))).toEqual(['occurrence', 'older'])
})

test('Dialog search remains server-backed and clear freezes all history pages independently of the visible search', async () => {
  const first = { ...record, status: 'completed' as const, automationId: 'plan-a', stateVersion: 7 }
  const older = { ...first, id: 'other-plan', automationId: 'plan-b', stateVersion: 3 }
  const running = { ...record, id: 'running' }
  await act(async () => root.render(createElement(AutomationHistory, { api, snapshot: historySnapshot, active: true, onOccurrence: vi.fn() })))
  await resolve({ occurrences: [first, running] })
  const input = host.querySelector<HTMLInputElement>('input[aria-label="搜索执行记录"]')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '天气')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  const request = vi.mocked(api.request)
  expect(request).toHaveBeenLastCalledWith('listAutomationHistory', expect.objectContaining({ search: '天气', limit: 30 }))
  await resolve({ occurrences: [first] })
  const clear = () => host.querySelector<HTMLButtonElement>('[aria-label="清空记录"]')!.click()
  await act(async () => clear())
  expect(document.body.textContent).toContain('清空全部执行记录？')
  await act(async () => button('取消').click())
  expect(request.mock.calls.some(([method]) => method === 'deleteAutomationOccurrence')).toBe(false)
  const cursor = { startedAt: first.startedAt, id: first.id }
  let finishSecondPage!: (page: AutomationHistoryPage) => void
  request.mockImplementation(async (method, value) => {
    if (method === 'deleteAutomationOccurrence') return undefined as never
    const query = value as { before?: unknown; limit?: number }
    if (query.limit !== 100) return { occurrences: [first, running] } as never
    if (!query.before) return { occurrences: [first, running], nextCursor: cursor } as never
    return new Promise<AutomationHistoryPage>(resolve => { finishSecondPage = resolve }) as never
  })
  await act(async () => clear())
  await act(async () => button('确认清空').click())
  expect(request.mock.calls.filter(([method]) => method === 'deleteAutomationOccurrence')).toHaveLength(0)
  expect(request.mock.calls.filter(([method, query]) => method === 'listAutomationHistory' && (query as { limit?: number }).limit === 100)).toEqual([
    ['listAutomationHistory', { automationId: undefined, limit: 100, before: undefined }],
    ['listAutomationHistory', { automationId: undefined, limit: 100, before: cursor }],
  ])
  await act(async () => finishSecondPage({ occurrences: [older] }))
  expect(request.mock.calls.filter(([method]) => method === 'deleteAutomationOccurrence')).toEqual([
    ['deleteAutomationOccurrence', { id: first.id, expectedVersion: 7 }],
    ['deleteAutomationOccurrence', { id: older.id, expectedVersion: 3 }],
  ])
})
