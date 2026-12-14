// @vitest-environment jsdom
/*
 * [OUTPUT]: 中断、失败和停止共用员工回复气泡与底部状态行。错误浮层核对原始原因，轨迹按原运行翻页汇总。
 * [OUTPUT]: 输入已提交和员工已接收分开显示，执行摘要与接收回执共用判断。
 * [OUTPUT]: 数字员工从思考到回复完成沿用同一消息行头像，运行中与完成后共用消息下方唯一的元信息行，时间在首位，步骤按原顺序展开。
 * [OUTPUT]: Claude 公开说明、原生思考和工具间隙均保留在途动作行，流式正文至完成沿用同一气泡，重开历史显示最终回复。
 * [OUTPUT]: 时间排在步骤左侧，同一条流式消息在终稿先到或切换分页时保留气泡节点。
 * [OUTPUT]: Claude 运行时展开实时步骤，结束后从底部摘要或消息工具栏打开同一轮轨迹，关闭后焦点回到原按钮。
 * [OUTPUT]: Claude 公开说明和终稿分泡，当前活动与历史步骤默认收起，可回看工具状态与耗时。
 * [OUTPUT]: 普通 Claude 会话的投递确认先于原生接收回执，不依赖助手正文。
 * [OUTPUT]: Claude 首段到终稿沿用同一气泡，工具跨步骤和历史读取，显式消息仅一份。
 * [OUTPUT]: 流式正文沿用最终消息卡节点；执行阶段可停止和等待批准，回复正文阶段无额外状态行。
 * [OUTPUT]: 聊天折叠仍可读两行真实思考，展开状态与证据节点保持。
 * [OUTPUT]: 临时卡及内部思考/工具组默认收起，当前动作随原Run更新；手动展开选择跨正文/工具增量保持。
 * [OUTPUT]: 所有终态执行卡不再挂查看/继续/任务结果；执行与普通消息共用可打开的员工资料头像及rounded-md。
 * [OUTPUT]: 历史预取期间保留当前窗口的实时执行卡，窗口移出后才卸载；不以最新页标记提前清空思考。
 * [OUTPUT]: 运行卡无常驻查看；历史失败/自动化镜像仅回到原消息页，新终态不闪退。
 * [OUTPUT]: 五项反馈的调度额度/取消接续或历史展示回归；具体验证边界以本文件用例为准。
 * [OUTPUT]: 覆盖增大任务额度、真实继续消息或本次运行同类批准；各文件以具体用例限定验证范围。
 * [OUTPUT]: 本轮覆盖复制/员工入口、定时运行防连点、失败过程、严格私有判断及保留原预算的显式继续；实际范围以各用例为准。
 * [OUTPUT]: 已载入执行流夹具显式限定非空ConversationView，保留共享ChatView新增加载态的类型边界。
 * [OUTPUT]: 定时触发与手动消息使用同一个个人资料头像，原任务执行镜像继续覆盖。
 * [OUTPUT]: 定时任务聊天镜像沿原Run读取思考/工具，固定消息定位仍展示，完成后仅保留公开答复。
 * [OUTPUT]: 任务/文件迁入右侧后移除旧互斥view夹具，保留主聊天页面隐藏/恢复时执行读取生命周期检查。
 * [OUTPUT]: 流式消息先于Run快照时不闪现空回复泡；已有正文持续显示。
 * [OUTPUT]: 思考增量在受控轨迹内更新，收起后新增内容可读，工具接续不丢思考；空态无伪造思考。
 * [INPUT]: 生产 ChatView 与 ExecutionFeed、执行中事件窗口。
 * [OUTPUT]: 最终消息发布前出现员工卡片，文本增量实时可见；结束与隐藏时不重复挂载过程。
 * [POS]: 聊天页执行流回归；隔离 composer/阅读及 IPC，不调用模型。
 * [PROTOCOL]: 修改同步 Header 与 tests/.folder.md。
 */
import { act, createElement, useRef, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { beforeEach, afterEach, expect, test, vi } from 'vitest'
import { useMessageReplyEvidence } from '../apps/electron/src/renderer/components/detail-panel/use-message-reply-evidence'
import { ChatView } from '../apps/electron/src/renderer/pages/conversations/-components/chat-view'
import type { ExecutionEvidence } from '../packages/shared/src/domain/execution'
import type { AgentRun } from '../packages/shared/src/domain'
import { defaultUserProfile } from '../packages/shared/src/domain/profile'
import { nativeActivity } from '../packages/runtime/src/adapters/native-events'

vi.mock('../apps/electron/src/renderer/pages/conversations/-components/prompt-bar', () => ({ PromptBar: () => null }))
vi.mock('../apps/electron/src/renderer/pages/conversations/-components/conversation-header', () => ({ ConversationHeader: () => null }))
vi.mock('../apps/electron/src/renderer/pages/conversations/-components/use-conversation-reading', () => ({ useConversationReading: () => ({}) }))
const fixture = vi.hoisted(() => ({ evidence: [] as ExecutionEvidence[], active: false, source: '' }))
vi.mock('../apps/electron/src/renderer/components/detail-panel/useExecutionWindow', () => ({
  useExecutionWindow: (_client: unknown, active: boolean, source: string) => { fixture.active = active; fixture.source = source; return { root: useRef(null), evidence: fixture.evidence, loading: false } },
}))

vi.mock('../apps/electron/src/renderer/components/detail-panel/use-message-reply-evidence', () => ({
  useMessageReplyEvidence: vi.fn(() => ({ root: useRef(null), events: fixture.evidence, error: '', retry: () => {} })),
}))

const run: AgentRun = { id: 'run', agentId: 'employee', agentName: '员工', phase: 'execution', responseKind: 'task', conversationId: 'chat', triggerMessageId: 'question', messageId: 'answer', status: 'running', createdAt: '2026-10-16T00:00:00Z', toolEvents: [] }
type LoadedChatProps = ComponentProps<typeof ChatView> & { detail: NonNullable<ComponentProps<typeof ChatView>['detail']> }
let host: HTMLDivElement, root: Root, props: LoadedChatProps
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  fixture.evidence = []
  vi.mocked(useMessageReplyEvidence).mockClear()
  Element.prototype.getAnimations = () => []
  const noop = () => {}
  props = {
    api: { request: async (method: string) => method === 'listConversationQueue' ? { items: [] } : [], subscribe: () => () => {} }, pageActive: true,
    detail: { conversation: { id: 'chat', kind: 'direct', title: '员工', agentIds: ['employee'] }, messages: [], messagePage: { items: [] }, runs: [run], turns: [], workItems: [], artifacts: [], materials: [] },
    snapshot: { conversations: [], resources: [], agents: [{ id: 'employee', name: '员工', skillIds: [], knowledgeIds: [] }], approvals: [], connections: [], userProfile: defaultUserProfile },
    draft: { text: '', mentionIds: [] }, questionReplies: { values: {} }, artifactActions: { values: {} },
    pageEdges: { before: true, after: true }, onReading: noop, onLocation: noop, onScrollPosition: noop, onLatest: async () => true,
  } as unknown as LoadedChatProps
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals() })
const render = async () => { await act(async () => root.render(createElement(ChatView, props))) }
const textEvent = (text: string, revision: number): ExecutionEvidence => ({ id: 'text', eventType: 'agent.text.block', payload: { text, itemId: 'text' }, agentRunId: run.id, runId: run.id, conversationId: run.conversationId, agentId: run.agentId, createdAt: run.createdAt, updatedAt: run.createdAt, sequence: 1, revision, contentLength: text.length, deferred: false })

function interruptedConversation() {
  const question = { id: run.triggerMessageId, conversationId: run.conversationId, turnId: 'original', senderType: 'user' as const, senderId: 'user',
    senderName: '我', content: '今天的 AI 新闻', status: 'completed' as const, sequence: 1, createdAt: run.createdAt }
  const turn = { id: question.turnId, conversationId: question.conversationId, triggerMessageId: question.id, status: 'interrupted' as const,
    createdAt: run.createdAt, finishedAt: '2026-10-16T01:31:08.500Z', generation: 0, publicMessages: 0, modelCalls: 1, reason: '应用重启，当前轮次中断' }
  const interrupted = { ...run, turnId: turn.id, status: 'interrupted' as const, finishedAt: turn.finishedAt,
    progress: [{ id: 'stage:employee_start', kind: 'stage' as const, text: '员工已接收消息，正在处理', createdAt: run.createdAt, updatedAt: run.createdAt }] }
  props.detail = { ...props.detail, messages: [question], turns: [turn], runs: [interrupted],
    messagePage: { ...props.detail.messagePage, items: [{ messageId: question.id, sequence: 1, status: 'available', message: question }] } }
  return { question, turn, interrupted }
}

const openReplyError = async (row: Element) => {
  const trigger = row.querySelector<HTMLButtonElement>('.message-meta-bottom [data-slot="message-error-trigger"]')!
  expect(trigger.textContent).toMatch(/错误详情$/)
  await act(async () => trigger.click())
  const details = document.querySelector<HTMLElement>('[data-slot="popover-content"][aria-label="错误详情"]')!
  expect(details).not.toBeNull()
  expect(row.contains(details)).toBe(false)
  return details
}

test('uses the ordinary employee bubble, timestamp, steps and error popover for an interrupted schedule', async () => {
  const { interrupted } = interruptedConversation()
  const error = '执行连接关闭\n服务返回 502，完整信息保留。'
  props.detail.runs = [{ ...interrupted, error, origin: { kind: 'automation', name: '每日资讯', automationId: 'plan', occurrenceId: 'today', authorizedFingerprint: 'fixture' } }]
  fixture.evidence = Array.from({ length: 7 }, (_, i) => toolActivity('lookup-' + i, i === 3 ? 'failed' : 'completed', i + 1))
  const request = vi.spyOn(props.api, 'request')
  await render()
  const question = host.querySelector('.message-row.user')!
  expect(question.querySelector('.message-receipt.is-received')).not.toBeNull()
  expect(question.querySelector('[data-interrupted-turn-id]')).toBeNull()
  expect(question.textContent).not.toMatch(/中断|查看执行过程|502/)
  expect(host.querySelectorAll('.message-row.agent')).toHaveLength(1)
  const row = host.querySelector<HTMLElement>('.message-row.agent [data-chat-execution-run="run"]')!
  expect(row.querySelector('.message-card.soft-card.w-fit .message-bubble')?.textContent).toBe('本次回复已中断。')
  expect(row.querySelector('header, details, [data-slot="chat-execution-viewport"], .message-card.w-full')).toBeNull()
  expect(row.textContent).not.toMatch(/502|已保留原有回复|查看更早的步骤/)
  const footer = row.querySelector('.message-steps[data-interrupted-turn-id="original"] .message-meta-bottom')!
  expect(footer.closest('.message-card')).toBeNull()
  expect(footer.firstElementChild?.getAttribute('datetime')).toBe(run.createdAt)
  expect(footer.textContent).toMatch(/已中断.*7 个步骤.*1 个失败.*5469 秒.*错误详情/)
  const detail = await openReplyError(row)
  expect(detail.textContent).toBe(error)
  await pressEscape(detail)
  await toggleSteps()
  expect(traceDialog()?.dataset.runId).toBe(run.id)
  expect(traceDialog()?.querySelectorAll('[data-node-id^="lookup-"]')).toHaveLength(7)
  expect(request).not.toHaveBeenCalledWith('listNativeActions', expect.anything())
  expect(host.querySelectorAll('[data-reading-message-id]')).toHaveLength(1)
})

test('loads all pages of interrupted steps into the standard trace without replaying the task', async () => {
  const { turn } = interruptedConversation()
  const actual = await vi.importActual<typeof import('../apps/electron/src/renderer/components/detail-panel/use-message-reply-evidence')>('../apps/electron/src/renderer/components/detail-panel/use-message-reply-evidence')
  const hook = vi.mocked(useMessageReplyEvidence)
  const original = hook.getMockImplementation()!
  hook.mockImplementation(actual.useMessageReplyEvidence)
  const request = vi.fn(async (method: string, input: { afterRevision?: number }) => {
    if (method !== 'listExecutionEvidence') return []
    return input.afterRevision === undefined
      ? { items: [toolActivity('first', 'completed', 1)], next: 1, revision: 2 }
      : { items: [toolActivity('second', 'failed', 2)], revision: 2 }
  })
  props.api = { ...props.api, request: request as unknown as typeof props.api.request }
  try {
    await render()
    const row = host.querySelector('.message-row.agent')!
    expect(row.textContent).toMatch(/2 个步骤.*1 个失败/)
    expect(row.textContent).not.toContain('查看更早的步骤')
    expect(request).toHaveBeenCalledWith('listExecutionEvidence', { runId: run.id, conversationId: run.conversationId, projection: 'chat', afterRevision: 1 })
    const details = await openReplyError(row)
    expect(details.textContent).toBe(turn.reason)
    await pressEscape(details)
    await toggleSteps()
    expect(traceDialog()?.querySelector('[data-node-id="first"]')).not.toBeNull()
    expect(traceDialog()?.querySelector('[data-node-id="second"]')).not.toBeNull()
    expect(request).not.toHaveBeenCalledWith('sendMessage', expect.anything())
  } finally { hook.mockImplementation(original) }
})

test('keeps recorded progress and tools available when the interruption has no execution timeline', async () => {
  const { turn, interrupted } = interruptedConversation()
  props.detail.runs = [{ ...interrupted, toolEvents: [{ id: 'lookup', status: 'completed', name: 'web_search', detail: '核对新闻来源', createdAt: run.createdAt }],
    progress: [...interrupted.progress, { ...interrupted.progress[0], id: 'summary', kind: 'summary', text: '已找到两份资料' }] }]
  await render()
  const row = host.querySelector('.message-row.agent')!
  expect(row.textContent).not.toContain('web_search')
  const body = await openReplyError(row)
  expect(body.textContent).toContain(turn.reason)
  expect(body.textContent).toContain('已记录的进展')
  expect(body.textContent).toContain('已找到两份资料')
  expect(body.textContent).toContain('web_search')
  expect(body.textContent).not.toContain('员工已接收消息，正在处理')
})

test.each([
  ['chat', '已找到第一篇论文。'],
  ['task', '已找到第一篇论文。'],
  ['task', ''],
] as const)('keeps a %s interruption with the original employee message (content=%s)', async (responseKind, content) => {
  const { question, interrupted, turn } = interruptedConversation()
  const answer = { ...question, id: interrupted.messageId, runId: interrupted.id, senderType: 'agent' as const,
    senderId: run.agentId, senderName: run.agentName, sequence: 2, status: 'interrupted' as const, content }
  props.detail = { ...props.detail, runs: [{ ...interrupted, responseKind }], messages: [question, answer],
    messagePage: { ...props.detail.messagePage, items: [...props.detail.messagePage.items, { messageId: answer.id, sequence: 2, status: 'available', message: answer }] } }
  await render()
  expect(host.querySelectorAll('.message-row.agent')).toHaveLength(1)
  expect(host.querySelector('#message-question')?.textContent).not.toContain('中断')
  const row = host.querySelector('#message-answer')!
  expect(row.textContent).not.toMatch(/暂无公开内容|请查看执行过程|可在执行过程中查看/)
  if (content) expect(row.textContent?.split(content)).toHaveLength(2)
  expect(publicBubbles().map(el => el.textContent)).toEqual([content || '本次回复已中断。'])
  expect(row.querySelectorAll('.message-meta-bottom')).toHaveLength(1)
  expect(row.querySelector('header, [data-slot="chat-execution-viewport"]')).toBeNull()
  expect((await openReplyError(row)).textContent).toBe(turn.reason)
})

test.each(['no-run', 'decision'] as const)('shows a %s interruption once below the question without exposing private processing', async kind => {
  const { turn, interrupted } = interruptedConversation()
  const saved = { ...interrupted, phase: 'decision' as const, messageId: '', error: '连接不可用' }
  props.detail.runs = kind === 'decision' ? [saved] : []
  fixture.evidence = [textEvent('内部决策正文不可展示', 1)]
  await render()
  expect(host.querySelector('#message-question [data-interrupted-turn-id]')).toBeNull()
  expect(host.querySelectorAll('.message-row.agent')).toHaveLength(1)
  const row = host.querySelector('#message-question + .message-row.agent')!
  expect(row.querySelector('.message-avatar')).not.toBeNull()
  expect(publicBubbles().map(el => el.textContent)).toEqual(['本次回复已中断。'])
  expect(row.querySelector('[data-interrupted-turn-id="original"]')).not.toBeNull()
  const details = await openReplyError(row)
  expect(details.textContent).toContain(kind === 'decision' ? saved.error : turn.reason)
  expect(details.textContent).toContain('没有执行步骤')
  expect(document.body.textContent).not.toContain('内部决策正文不可展示')
  expect(useMessageReplyEvidence).not.toHaveBeenCalled()
  expect(host.querySelectorAll('[data-reading-message-id]')).toHaveLength(1)
})

test('keeps a failed decision and its details below the question, then clears them when the same employee retries', async () => {
  const { interrupted, turn } = interruptedConversation()
  const failed = { ...interrupted, phase: 'decision' as const, messageId: '', status: 'failed' as const, error: 'HTTP 401: invalid key' }
  props.detail = { ...props.detail, runs: [failed], turns: [{ ...turn, status: 'failed' }] }
  await render()
  expect(host.querySelector('#message-question')?.textContent).not.toContain('认证失败')
  const row = host.querySelector('#message-question + .message-row.agent')!
  expect(row.querySelector('.message-bubble')?.textContent).toBe('本次回复失败。')
  expect(row.textContent).not.toContain(failed.error)
  expect((await openReplyError(row)).textContent).toContain(failed.error)
  expect(useMessageReplyEvidence).not.toHaveBeenCalled()
  props.detail = { ...props.detail, runs: [failed, { ...failed, id: 'retry', status: 'completed', createdAt: turn.finishedAt }] }
  await render()
  expect(host.querySelectorAll('.message-row.agent')).toHaveLength(0)
})

test.each(['failed', 'cancelled', 'interrupted'] as const)('retains %s execution content at its original message without persistent action buttons', async status => {
  const trigger = { id: 'question', conversationId: 'chat', senderType: 'user' as const, senderId: 'user', senderName: '我', content: '统计周报', status: 'completed' as const, sequence: 1, createdAt: run.createdAt }
  const request = vi.fn(async (_method: string) => undefined)
  props = { ...props, api: { ...props.api, request: request as typeof props.api.request }, detail: { ...props.detail, runs: [{ ...run, workId: 'old-work', status, error: '网络断开' }], messages: [trigger], messagePage: { ...props.detail.messagePage, items: [{ messageId: trigger.id, sequence: 1, status: 'available', message: trigger }] } } }
  fixture.evidence = [textEvent('已经整理第一部分周报', 1)]
  await render()
  expect(host.querySelectorAll('[data-chat-execution-run]')).toHaveLength(1)
  expect(host.textContent).not.toContain('已经整理第一部分周报')
  const details = await openReplyError(host)
  expect(details.textContent).toContain('网络断开')
  expect(details.textContent).toContain('已经整理第一部分周报')
  expect(host.textContent).not.toContain('已有过程保留')
  expect(host.textContent).not.toContain('已取消 ·')
  expect(publicBubbles().map(el => el.textContent)).toEqual([{ failed: '本次回复失败。', interrupted: '本次回复已中断。', cancelled: '本次回复已停止。' }[status]])
  expect(host.querySelector('[data-chat-execution-run] .message-card.w-fit')).not.toBeNull()
  expect(host.querySelector('[data-chat-execution-run] .button-row')).toBeNull()
  for (const label of ['继续', '查看', '任务结果']) expect([...host.querySelectorAll('button')].map(button => button.textContent)).not.toContain(label)
  expect(request.mock.calls.filter(([method]) => method === 'sendMessage' || method === 'getTaskResult')).toHaveLength(0)
})

test('renders a scheduled message with the ordinary profile avatar and no schedule badge', async () => {
  const manual = { id: 'manual', conversationId: 'chat', senderType: 'user' as const, senderId: 'user', senderName: '我', content: '查天气', status: 'completed' as const, sequence: 1, createdAt: run.createdAt }
  const scheduled = {
    ...manual, id: 'scheduled', senderId: 'automation', senderName: '定时任务', sequence: 2,
    origin: { kind: 'automation' as const, automationId: 'plan', occurrenceId: 'occurrence', name: '每日天气', authorizedFingerprint: 'fixture' },
  }
  props.detail = {
    ...props.detail,
    messages: [manual, scheduled],
    messagePage: { ...props.detail.messagePage, items: [manual, scheduled].map(message => ({ messageId: message.id, sequence: message.sequence, status: 'available', message })) },
  }

  await render()

  const manualAvatar = host.querySelector('#message-manual .message-avatar')
  const scheduledAvatar = host.querySelector('#message-scheduled .message-avatar')
  const profileLabel = `查看 ${defaultUserProfile.displayName} 的个人资料`
  expect(manualAvatar?.querySelector('button')?.getAttribute('aria-label')).toBe(profileLabel)
  expect(scheduledAvatar?.querySelector('button')?.getAttribute('aria-label')).toBe(profileLabel)
  expect(scheduledAvatar?.querySelector('[aria-label="定时任务"]')).toBeNull()
})

test('retains failed automation mirrors at a located public trigger', async () => {
  const trigger = { id: 'published-question', conversationId: 'chat', senderType: 'user' as const, senderId: 'automation', senderName: '定时任务', content: '统计周报', status: 'completed' as const, sequence: 1, createdAt: run.createdAt }
  props = { ...props, restoreAnchor: { messageId: trigger.id }, detail: { ...props.detail, runs: [], executionMirrors: [{ run: { ...run, conversationId: 'task-chat', status: 'cancelled', error: '达到本次自动化的时间预算' }, triggerMessage: trigger }], messages: [trigger], messagePage: { ...props.detail.messagePage, items: [{ messageId: trigger.id, sequence: 1, status: 'available', message: trigger }] } } }
  const request = vi.fn(async (_method: string) => undefined)
  props = { ...props, api: { ...props.api, request: request as typeof props.api.request } }
  fixture.evidence = [textEvent('已读取的周报统计过程', 1)]
  await render()
  expect(host.querySelector('[data-chat-execution-run]')).not.toBeNull()
  expect((await openReplyError(host)).textContent).toContain('已读取的周报统计过程')
  expect(useMessageReplyEvidence).toHaveBeenCalledWith(props.api, expect.objectContaining({ conversationId: 'task-chat', id: run.id }), true)
  for (const label of ['继续', '查看', '任务结果']) expect([...host.querySelectorAll('button')].map(button => button.textContent)).not.toContain(label)
  expect(request.mock.calls.filter(([method]) => method === 'sendMessage' || method === 'getTaskResult')).toHaveLength(0)
})

test.each(['已核对两条新闻。', ''])('attaches a stopped schedule to its mirrored reply just once (content=%s)', async content => {
  const { question, interrupted } = interruptedConversation()
  const publication = { automationId: 'plan', occurrenceId: 'today', sourceConversationId: 'task-chat' }
  const trigger = { ...question, automationPublication: { ...publication, sourceMessageId: interrupted.triggerMessageId } }
  const answer = { ...trigger, id: 'visible-answer', senderType: 'agent' as const, senderId: run.agentId, sequence: 2,
    status: 'streaming' as const, content, automationPublication: { ...publication, sourceMessageId: interrupted.messageId } }
  const mirror = { ...interrupted, conversationId: 'task-chat', error: '定时执行被中断' }
  const messages = [trigger, answer]
  props.detail = { ...props.detail, messages, runs: [], turns: [], executionMirrors: [{ run: mirror, triggerMessage: trigger }],
    messagePage: { ...props.detail.messagePage, items: messages.map(message => ({ messageId: message.id, sequence: message.sequence, status: 'available', message })) } }
  await render()
  expect(host.querySelectorAll('.message-row.agent')).toHaveLength(1)
  expect(publicBubbles().map(el => el.textContent)).toEqual([content || '本次回复已中断。'])
  const row = host.querySelector('#message-visible-answer')!
  expect((await openReplyError(row)).textContent).toBe(mirror.error)
  expect(useMessageReplyEvidence).toHaveBeenCalledWith(props.api, mirror, true)
})

test.each([false, true])('mirrors scheduled reasoning and tools from the original run, including located messages (%s)', async located => {
  const publication = { automationId: 'plan', occurrenceId: 'occurrence', sourceConversationId: 'task-chat', sourceMessageId: 'question' }
  const trigger = { id: 'published-question', conversationId: 'chat', senderType: 'user' as const, senderId: 'automation', senderName: '定时任务', content: '查天气', status: 'completed' as const, sequence: 1, createdAt: run.createdAt, automationPublication: publication }
  const answer = { ...trigger, id: 'published-answer', senderType: 'agent' as const, senderId: 'employee', content: '', status: 'streaming' as const, sequence: 2, automationPublication: { ...publication, sourceMessageId: 'answer' } }
  const mirroredRun = { ...run, conversationId: 'task-chat' }
  const onTrace = vi.fn()
  // A live answer may arrive before the next metadata refresh supplies its public message id.
  props = { ...props, onTrace, ...(located ? { focusMessage: { id: trigger.id, requestId: 'locate' }, restoreAnchor: { messageId: trigger.id } } : {}), detail: { ...props.detail, runs: [], executionMirrors: [{ run: mirroredRun, triggerMessage: trigger }], messages: [trigger, answer], messagePage: { ...props.detail.messagePage, items: [trigger, answer].map(message => ({ messageId: message.id, sequence: message.sequence, status: 'available' as const, message })) } } }
  Element.prototype.scrollIntoView = vi.fn()
  fixture.evidence = [{ ...textEvent('核对天气来源', 1), id: 'reason', conversationId: 'task-chat', eventType: 'agent.reasoning.block' }]
  await render()
  expect(host.querySelectorAll('[data-chat-execution-run="run"]')).toHaveLength(1)
  await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="展开处理过程"]')!.click())
  await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="思考过程"]')!.click())
  expect(host.textContent).toContain('核对天气来源')
  expect(host.querySelector('[data-reading-message-id="published-answer"]')).toBeNull()
  expect(fixture.source).toBe('task-chat')
  fixture.evidence = [...fixture.evidence, { ...textEvent('', 1), ...nativeActivity('browser', { type: 'mcpToolCall', server: 'boai', tool: 'browser_tool', arguments: { action: 'snapshot' }, status: 'completed' }, true), sequence: 2 } as ExecutionEvidence]
  await render()
  expect(host.textContent).toContain('browser_tool')
  expect(host.textContent).toContain('核对天气来源')
  expect(host.querySelector('[aria-label="查看完整执行过程"]')).toBeNull()
  expect(onTrace).not.toHaveBeenCalled()
  props = { ...props, pageActive: false }; await render()
  expect(fixture.active).toBe(false)
  props = { ...props, pageActive: true, detail: { ...props.detail, executionMirrors: [{ run: { ...mirroredRun, status: 'waiting_approval' }, triggerMessage: trigger }] } }; await render()
  expect(fixture.active).toBe(true)
  expect(host.textContent).toContain('等待批准')
  const streaming = { ...answer, content: '天气查询已' }
  props = { ...props, detail: { ...props.detail, executionMirrors: [{ run: mirroredRun, triggerMessage: trigger }], messages: [trigger, streaming] } }
  await render()
  const replyCard = host.querySelector('[data-reading-message-id="published-answer"] .message-card')
  expect(replyCard?.textContent).toContain('天气查询已')
  expect(host.querySelector('[data-chat-execution-run]')).toBeNull()
  const final = { ...answer, status: 'completed' as const, content: '天气查询完成' }
  props = { ...props, detail: { ...props.detail, executionMirrors: [], messages: [trigger, final], messagePage: { ...props.detail.messagePage, items: [trigger, final].map(message => ({ messageId: message.id, sequence: message.sequence, status: 'available' as const, message })) } } }
  await render()
  expect(host.querySelector('[data-chat-execution-run]')).toBeNull()
  expect(host.textContent).toContain('天气查询完成')
  expect(host.querySelector('[data-reading-message-id="published-answer"] .message-card')).toBe(replyCard)
})

test('shows the employee execution card immediately and streams updates before a final message exists', async () => {
  await render()
  expect(host.querySelector('[data-chat-execution-run="run"]'), '执行开始就应出现员工消息卡片').not.toBeNull()
  expect(host.querySelector('[data-slot="loading-state"]')).not.toBeNull()
  expect(host.querySelector('[data-slot="thinking-state"]')).toBeNull()
  expect(host.textContent).not.toContain('等待员工输出')
  fixture.evidence = [textEvent('正在读取文件', 1)]; await render()
  await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="展开处理过程"]')!.click())
  expect(host.textContent).toContain('正在读取文件')
  fixture.evidence = [textEvent('正在读取文件，已找到需要修改的位置', 2)]; await render()
  expect(host.textContent).toContain('正在读取文件，已找到需要修改的位置')
  expect(props.detail.messages).toHaveLength(0)
  props = { ...props, detail: { ...props.detail, runs: [{ ...run, status: 'completed' }] } }; await render()
  expect(host.querySelector('[data-chat-execution-run]')).toBeNull()
})

test('streams returned reasoning through a retained disclosure and keeps it alongside subsequent tools', async () => {
  const reasoning = (text: string, revision: number): ExecutionEvidence => ({ ...textEvent(text, revision), id: 'reason', eventType: 'agent.reasoning.block' })
  fixture.evidence = [reasoning('先检查输入', 1)]; await render()
  await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="展开处理过程"]')!.click())
  const trigger = () => host.querySelector<HTMLButtonElement>('[aria-label="思考过程"]')!
  expect(trigger().getAttribute('aria-expanded')).toBe('false')
  await act(async () => trigger().click())
  expect(trigger().getAttribute('aria-expanded')).toBe('true')
  expect(trigger().textContent).toContain('思考中')
  expect(host.textContent).toContain('先检查输入')
  await act(async () => trigger().click())
  fixture.evidence = [reasoning('先检查输入，再核对实际文件', 2)]; await render()
  expect(trigger().getAttribute('aria-expanded')).toBe('false')
  await act(async () => trigger().click())
  expect(host.textContent).toContain('先检查输入，再核对实际文件')
  fixture.evidence = [...fixture.evidence, {
    ...textEvent('', 1), ...nativeActivity('command', { type: 'commandExecution', command: 'cat input.txt', aggregatedOutput: '实际输入', status: 'completed', exitCode: 0 }, true), sequence: 2,
  } as ExecutionEvidence]
  await render()
  expect(trigger().textContent).toContain('思考过程')
  expect(host.textContent).toContain('cat input.txt')
  expect(host.textContent).toContain('先检查输入，再核对实际文件')
  expect(props.detail.messages).toHaveLength(0)
})

test('starts chat tool groups collapsed and keeps manual expansion across new steps', async () => {
  const command = (id: string, sequence: number) => ({ ...textEvent('', 1), ...nativeActivity(id, { type: 'commandExecution', command: `cat ${id}.txt`, status: 'running' }, false), sequence } as ExecutionEvidence)
  fixture.evidence = [command('first', 1), command('second', 2)]
  await render()
  await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="展开处理过程"]')!.click())
  const group = () => host.querySelector<HTMLButtonElement>('[data-slot="chat-execution-viewport"] [data-slot="collapsible-trigger"]')!
  expect(group().getAttribute('aria-expanded')).toBe('false')
  fixture.evidence = [...fixture.evidence, command('third', 3)]
  await render()
  expect(group().getAttribute('aria-expanded')).toBe('false')
  await act(async () => group().click())
  expect(group().getAttribute('aria-expanded')).toBe('true')
  fixture.evidence = [...fixture.evidence, command('fourth', 4)]
  await render()
  expect(group().getAttribute('aria-expanded')).toBe('true')
  expect(host.textContent).toContain('cat fourth.txt')
})

test('shows one header row with the current action and right-side timer, keeping the full process expandable', async () => {
  fixture.evidence = [{ ...textEvent('先检查输入', 1), eventType: 'agent.reasoning.block' }]
  await render()
  const viewport = () => host.querySelector<HTMLElement>('[data-slot="chat-execution-viewport"]')!
  const thinking = host.querySelector('[data-slot="thinking-state"]')
  const card = host.querySelector('[data-chat-execution-run]')!
  expect(card.querySelector('footer')).toBeNull()
  expect(card.querySelector('header [aria-label="停止本次执行"]')?.textContent).toBe('')
  expect(card.querySelector('header [aria-label="展开处理过程"]')).not.toBeNull()
  expect(card.querySelector('header [role="status"]')?.textContent).toBe('正在处理')
  expect(card.querySelector('[data-slot="execution-header-actions"] [data-slot="execution-elapsed"]')).not.toBeNull()
  expect(card.querySelector('[data-slot="loading-state"] [data-slot="execution-elapsed"]')).toBeNull()
  expect(viewport().style.height).toBe('auto')
  expect(card.querySelector('[data-slot="reasoning-preview"]')?.textContent).toBe('先检查输入')
  expect(card.querySelector('[data-slot="reasoning-preview"]')?.classList.contains('line-clamp-2')).toBe(true)
  expect(viewport().dataset.collapsed).toBe('true')
  expect(viewport().firstElementChild?.hasAttribute('inert')).toBe(false)
  props = { ...props, detail: { ...props.detail, runs: [{ ...run, toolEvents: [{ id: 'tool', name: 'browser_tool', status: 'running', detail: '', createdAt: run.createdAt }] }] } }
  fixture.evidence = [...fixture.evidence, { ...textEvent('', 1), ...nativeActivity('command', { type: 'commandExecution', command: 'cat input.txt', status: 'completed', exitCode: 0 }, true), sequence: 2 } as ExecutionEvidence]
  await render()
  expect(card.querySelector('header [role="status"]')?.textContent).toBe('正在执行 · browser_tool')
  expect(viewport().dataset.collapsed).toBe('true')
  expect(host.textContent).not.toContain('cat input.txt')
  await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="展开处理过程"]')!.click())
  expect(viewport().dataset.collapsed).toBe('false')
  expect(viewport().firstElementChild?.hasAttribute('inert')).toBe(false)
  expect(host.querySelector('[data-slot="thinking-state"]')).toBe(thinking)
  expect(host.textContent).toContain('cat input.txt')
  await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="收起处理过程"]')!.click())
  expect(viewport().dataset.collapsed).toBe('true')
  expect(host.querySelector('[data-slot="thinking-state"]')).toBe(thinking)
  props = { ...props, detail: { ...props.detail, runs: [{ ...run, progress: [{ id: 'progress', kind: 'commentary', text: '正在核对结果', createdAt: run.createdAt, updatedAt: run.createdAt }] }] } }
  await render()
  expect(card.querySelector('header [role="status"]')?.textContent).toBe('正在核对结果')
  for (let i = 0; i < 4; i++) {
    await act(async () => card.querySelector<HTMLButtonElement>('header [aria-expanded]')!.click())
    expect(viewport().dataset.collapsed).toBe(String(i % 2 !== 0))
  }
})

test('does not insert current execution into a restored history window', async () => {
  props = { ...props, restoreAnchor: { messageId: 'old-message' } }
  await render()
  expect(host.querySelector('[data-chat-execution-run]')).toBeNull()
})

test('does not flash an empty reply bubble when the message event arrives before run metadata', async () => {
  const message = { id: 'answer', conversationId: 'chat', senderType: 'agent' as const, senderId: 'employee', senderName: '员工', runId: run.id, content: '', status: 'streaming' as const, sequence: 2, createdAt: run.createdAt }
  props = { ...props, detail: { ...props.detail, runs: [], messages: [message], messagePage: { ...props.detail.messagePage, items: [{ messageId: message.id, sequence: 2, status: 'available', message }] } } }
  await render()
  expect(host.querySelector('.message-row.agent .message-card')).toBeNull()
  expect(host.querySelector('.typing-indicator')).toBeNull()
  props = { ...props, detail: { ...props.detail, runs: [run] } }; await render()
  expect(host.querySelectorAll('.message-row.agent .message-card')).toHaveLength(1)
  expect(host.querySelector('[data-slot="loading-state"]')).not.toBeNull()
  expect(host.querySelector('.typing-indicator')).toBeNull()
})

test('keeps already returned text visible when run metadata has not arrived yet', async () => {
  const message = { id: 'answer', conversationId: 'chat', senderType: 'agent' as const, senderId: 'employee', senderName: '员工', runId: run.id, content: '已经收到的正文', status: 'streaming' as const, sequence: 2, createdAt: run.createdAt }
  props = { ...props, detail: { ...props.detail, runs: [], messages: [message], messagePage: { ...props.detail.messagePage, items: [{ messageId: message.id, sequence: 2, status: 'available', message }] } } }
  await render()
  expect(host.textContent).toContain('已经收到的正文')
})

test.each(['message', 'api-preview', 'native-preview'] as const)('continues %s in the same message card through completion', async source => {
  const message = { id: 'answer', conversationId: 'chat', senderType: 'agent' as const, senderId: 'employee', senderName: '员工', runId: run.id, content: '', status: 'streaming' as const, sequence: 2, createdAt: run.createdAt }
  const update = async (text: string, complete = false) => {
    const preview = !complete && source !== 'message'
    const answer = { ...message, content: preview ? '' : text, status: complete ? 'completed' as const : 'streaming' as const }
    const messages = preview && source === 'native-preview' ? [] : [answer]
    props = { ...props, detail: { ...props.detail, runs: [complete ? { ...run, status: 'completed' } : run], replyPreviews: preview ? { [run.id]: text } : undefined, messages,
      messagePage: { ...props.detail.messagePage, items: messages.map(value => ({ messageId: value.id, sequence: value.sequence, status: 'available', message: value })) } } }
    fixture.evidence = [textEvent(text, text.length)]
    await render()
  }
  await update('')
  expect(host.querySelector('[data-chat-execution-run] [aria-label="停止本次执行"]')).not.toBeNull()
  await update('最终答复')
  const card = host.querySelector('.message-card')!
  expect(card.querySelector('.message-bubble')?.textContent).toBe('最终答复')
  expect(card.textContent).toBe('最终答复')
  expect(card.querySelector('[aria-label="停止本次执行"]')).toBeNull()
  expect(host.querySelector('[data-chat-execution-run]')).toBeNull()
  expect(host.querySelector('[data-reading-message-id="answer"]') !== null).toBe(source === 'message')
  await update('最终答复继续增加')
  expect(host.querySelector('.message-card')).toBe(card)
  expect(card.querySelector('.message-bubble')?.textContent).toBe('最终答复继续增加')
  await update('最终答复继续增加', true)
  expect(host.querySelector('.message-card')).toBe(card)
  expect(card.textContent).toBe('最终答复继续增加')
  expect(host.querySelectorAll('[data-reading-message-id="answer"]')).toHaveLength(1)
  expect(host.querySelectorAll('.message-bubble')).toHaveLength(1)
})

test('defers the provisional reply to the execution card while the run waits for approval', async () => {
  props = { ...props, detail: { ...props.detail, replyPreviews: { [run.id]: '正在开始回复' } } }
  await render()
  expect(host.querySelector('.message-bubble')?.textContent).toBe('正在开始回复')
  props = { ...props, detail: { ...props.detail, runs: [{ ...run, status: 'waiting_approval' }] } }
  await render()
  expect(host.querySelector('.message-bubble')).toBeNull()
  expect(host.querySelector('[data-chat-execution-run]')?.textContent).toContain('等待批准')
})

test('pauses execution reads only while the chat page is hidden and resumes when visible', async () => {
 const request = vi.spyOn(props.api, 'request')
 props = { ...props, pageActive: false }; await render()
 expect(fixture.active).toBe(false)
 expect(request).not.toHaveBeenCalled()
 props = { ...props, pageActive: true }; await render()
 expect(fixture.active).toBe(true)
 expect(request).toHaveBeenCalledWith('listNativeActions', expect.objectContaining({ runId: run.id }))
})


test('replaces the full-width live card with a single standard failure bubble', async () => {
  fixture.evidence = [textEvent('仍在处理的内容', 1)]
  await render()
  const before = host.querySelector('[data-chat-execution-run]')!.className
  props = { ...props, detail: { ...props.detail, runs: [{ ...run, status: 'failed', error: '网络断开' }] } }
  await render()
  expect(before).toContain('w-full')
  expect(host.querySelector('[data-chat-execution-run] .message-card.w-fit')).not.toBeNull()
  expect(host.querySelector('[data-slot="chat-execution-viewport"]')).toBeNull()
  expect(publicBubbles().map(node => node.textContent)).toEqual(['本次回复失败。'])
  expect((await openReplyError(host)).textContent).toContain('网络断开')
})

test('shows resource queue state instead of pretending the employee is generating', async () => {
  props = { ...props, detail: { ...props.detail, runs: [{ ...run, status: 'queued' }] } }
  await render()
  expect(host.textContent).toContain('等待执行资源')
  expect(host.textContent).not.toContain('正在处理')
  expect(host.querySelector('[aria-label="查看完整执行过程"]')).toBeNull()
  expect(host.querySelector('[data-chat-execution-run] .button-row')).toBeNull()
})

test('does not append old failures or terminal automation mirrors below the newest queued task', async () => {
  const old = { id: 'old-question', conversationId: 'chat', senderType: 'user' as const, senderId: 'user', senderName: '我', content: '上周的请求', status: 'completed' as const, sequence: 1, createdAt: run.createdAt }
  const current = { ...old, id: 'today-question', content: '调用浏览器查询一下南京的天气', sequence: 100, createdAt: '2026-10-24T00:00:00Z' }
  const historical = { ...run, id: 'old-failure', triggerMessageId: old.id, status: 'failed' as const, error: '已达到单次任务的工具步骤上限，请继续发送消息' }
  const mirror = { run: { ...historical, id: 'old-mirror', conversationId: 'task-old', error: '工作当前为 failed，不能重复执行' }, triggerMessage: { ...old, id: 'old-publication' } }
  props = { ...props, pageEdges: { before: true, after: false }, detail: { ...props.detail, messages: [current], messagePage: { ...props.detail.messagePage, items: [{ messageId: current.id, sequence: current.sequence, status: 'available', message: current }] }, runs: [{ ...run, status: 'queued', triggerMessageId: current.id }, historical], executionMirrors: [mirror] } }
  await render()
  expect(host.querySelectorAll('[data-chat-execution-run]')).toHaveLength(1)
  expect(host.textContent).toContain('等待执行资源')
  expect(host.textContent).not.toContain('工具步骤上限')
  expect(host.textContent).not.toContain('不能重复执行')
  // Reading the original page still exposes both original failures and their retained process.
  const originals = [old, mirror.triggerMessage]
  props = { ...props, restoreAnchor: { messageId: old.id }, pageEdges: { before: false, after: true }, detail: { ...props.detail, messages: originals, messagePage: { ...props.detail.messagePage, items: originals.map((message, index) => ({ messageId: message.id, sequence: index + 1, status: 'available' as const, message })) } } }
  await render()
  expect(host.querySelector('[data-chat-execution-run="old-failure"]')).not.toBeNull()
  expect(host.querySelector('[data-chat-execution-run="old-mirror"]')).not.toBeNull()
})

test('keeps the live execution card while an older page is in flight, then removes it only when its messages leave the window', async () => {
  const trigger = { id: 'question', conversationId: 'chat', senderType: 'user' as const, senderId: 'user', senderName: '我', content: '检查滚动', status: 'completed' as const, sequence: 10, createdAt: run.createdAt }
  props = { ...props, onPage: vi.fn(), detail: { ...props.detail, messages: [trigger], reading: { epoch: 1 } as typeof props.detail.reading, messagePage: { ...props.detail.messagePage, items: [{ messageId: trigger.id, sequence: 10, status: 'available', message: trigger }], beforeCursor: { id: trigger.id, sequence: 10 } } } }
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  fixture.evidence = [{ ...textEvent('持续生成的思考过程', 1), eventType: 'agent.reasoning.block' }]
  await render()
  await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="展开处理过程"]')!.click())
  await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="思考过程"]')!.click())
  const card = host.querySelector('[data-chat-execution-run="run"]')!
  const viewport = host.querySelector<HTMLElement>('.messages')!
  Object.defineProperties(viewport, { clientHeight: { value: 300 }, scrollHeight: { value: 2000 }, scrollTop: { value: 100, writable: true } })
  await act(async () => viewport.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: -80 })))
  expect(props.onPage).toHaveBeenCalledWith('before')
  props = { ...props, paging: true }; await render()
  expect(host.querySelector('[data-chat-execution-run="run"]')).toBe(card)
  expect(host.textContent).toContain('持续生成的思考过程')
  props = { ...props, paging: false, detail: { ...props.detail, messages: [], messagePage: { ...props.detail.messagePage, items: [] } } }; await render()
  expect(host.querySelector('[data-chat-execution-run="run"]')).toBeNull()
  vi.restoreAllMocks()
})

test.each([false, true])('uses the same interactive employee avatar for execution and normal messages (completed: %s)', async completed => {
  const configure = vi.fn()
  props = { ...props, onConfigureAgent: configure }
  if (completed) {
    const message = { id: 'answer', conversationId: 'chat', senderType: 'agent' as const, senderId: 'employee', senderName: '员工', content: '最终答复', status: 'completed' as const, sequence: 2, createdAt: run.createdAt }
    props = { ...props, detail: { ...props.detail, runs: [{ ...run, status: 'completed' }], messages: [message], messagePage: { ...props.detail.messagePage, items: [{ messageId: message.id, sequence: 2, status: 'available', message }] } } }
  }
  await render()
  const avatar = host.querySelector<HTMLButtonElement>('.message-avatar-trigger')!
  expect(avatar).not.toBeNull()
  expect(avatar.classList.contains('rounded-md')).toBe(true)
  expect(avatar.classList.contains('soft-button-round')).toBe(false)
  await act(async () => avatar.click())
  const popover = document.querySelector('.agent-info-popover')!
  expect(popover.textContent).toContain('员工')
  expect(popover.textContent).toContain('技能')
  await act(async () => [...popover.querySelectorAll('button')].find(button => button.textContent === '配置 Agent')!.click())
  expect(configure).toHaveBeenCalledWith(props.snapshot.agents[0])
})

const claude: AgentRun = { ...run, responseKind: 'chat', hasPublicExecutionSteps: false, backend: { kind: 'claude-local', profileId: 'claude', profileRevision: 1, externalInvocations: 1, sessionPolicy: 'scoped', toolControl: 'host-bridge' } }

function setClaudeView(current: AgentRun, content?: string, publishedId = current.messageId) {
  const messages = content ? [{ id: publishedId, senderType: 'agent' as const, senderId: current.agentId, senderName: current.agentName, runId: current.id,
    conversationId: current.conversationId, content, sequence: 2, status: 'completed' as const, createdAt: current.createdAt }] : []
  props = { ...props, detail: { ...props.detail, runs: [current], messages, messagePage: { ...props.detail.messagePage,
    items: messages.map(message => ({ messageId: message.id, sequence: message.sequence, status: 'available', message })) } } }
}

test('shows the Claude session delivery receipt before native output and upgrades it on native acceptance', async () => {
  const question = { id: claude.triggerMessageId, conversationId: claude.conversationId, senderType: 'user' as const, senderId: 'user', senderName: '我',
    content: 'hi', sequence: 1, status: 'completed' as const, createdAt: claude.createdAt }
  props = { ...props, detail: { ...props.detail, messages: [question], runs: [claude], messagePage: { ...props.detail.messagePage,
    items: [{ messageId: question.id, sequence: 1, status: 'available', message: question }] } } }
  await render()
  const receipt = () => host.querySelector('.message-receipt')?.getAttribute('aria-label')
  const activity = () => host.querySelector('[data-slot="message-steps-status"] [role="status"]')?.textContent
  expect(receipt()).toBe('已发送，等待员工处理')
  expect(activity()).toBe('等待员工响应…')
  const backend = { ...claude.backend!, sessionInputSubmitted: true as const }
  props = { ...props, detail: { ...props.detail, runs: [{ ...claude, backend }] } }
  await render()
  expect(receipt()).toBe('已提交到 Claude 会话')
  expect(activity()).toBe('等待员工响应…')
  expect(host.querySelector('.message-receipt.is-received')).not.toBeNull()
  props = { ...props, detail: { ...props.detail, runs: [{ ...claude, backend: { ...backend, inputAccepted: true } }] } }
  await render()
  expect(receipt()).toBe('员工已接收这条消息')
  expect(activity()).toBe('正在处理…')
})

const publicBubbles = () => Array.from(host.querySelectorAll<HTMLElement>('.message-row.agent .message-bubble'))
const stepToggle = () => host.querySelector<HTMLButtonElement>('[data-slot="message-steps-toggle"]')
const toggleSteps = async () => {
  const toggle = stepToggle()
  expect(toggle).not.toBeNull()
  await act(async () => toggle!.click())
}
const toolActivity = (id: string, status: 'completed' | 'inProgress' | 'failed', sequence: number): ExecutionEvidence => ({
  ...textEvent('', sequence), ...nativeActivity(id, { type: 'commandExecution', name: 'Bash', command: id, status }, status !== 'inProgress'), sequence,
  createdAt: new Date(Date.parse(claude.createdAt) + sequence * 1000).toISOString(),
  updatedAt: new Date(Date.parse(claude.createdAt) + sequence * 1000 + (status === 'inProgress' ? 0 : 500)).toISOString(),
}) as ExecutionEvidence

test.each(['claude-local', 'codex-local'] as const)('keeps %s text and its single time-first activity footer stable through completion', async backend => {
  const employeeRun = { ...claude, backend: { ...claude.backend!, kind: backend } }
  setClaudeView(employeeRun)
  fixture.evidence = [{ ...textEvent('内部思考', 1), eventType: 'agent.reasoning.block' }]
  await render()
  expect(host.textContent).not.toContain('内部思考')
  expect(host.querySelector('[aria-label="停止本次执行"]')).not.toBeNull()
  expect(stepToggle()?.getAttribute('aria-expanded')).toBe('false')
  expect(host.querySelector('[data-slot="message-steps-status"]')?.textContent).toContain('思考中')
  expect(host.querySelector('[data-slot="message-steps-list"]')).toBeNull()
  const avatar = host.querySelector('.message-row.agent > [data-slot="message-avatar"]')
  expect(avatar).not.toBeNull()
  fixture.evidence = [...fixture.evidence, { ...textEvent('你', 1), id: 'word' }]
  await render()
  const [bubble] = publicBubbles()
  const row = bubble.closest('article[data-slot="message"]')!
  expect(row.closest('[data-stream-space]')).toBeNull()
  expect(row.querySelector('.message-steps[data-live] .message-meta-bottom')?.textContent).toContain('正在回复')
  const meta = row.querySelector('.message-meta-bottom')!
  expect(meta.querySelector('time')).toBeNull()
  expect(row.querySelectorAll('.message-meta')).toHaveLength(1)
  expect(bubble.compareDocumentPosition(meta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(row.querySelector('[class*="claude-"],[data-slot^="claude-"]')).toBeNull()
  expect(row.querySelector(':scope > [data-slot="message-avatar"]')).toBe(avatar)
  expect(meta.querySelector('[role="status"].shimmer')?.textContent).toContain('正在回复')
  expect(row.querySelector('[data-slot="message-content"]')).not.toBeNull()
  expect(bubble.textContent).toBe('你')
  expect(host.querySelector('[aria-label="停止本次执行"]')).not.toBeNull()
  fixture.evidence = [{ ...textEvent('你好！', 2), id: 'word' }]
  await render()
  expect(bubble.textContent).toBe('你好！')
  setClaudeView({ ...employeeRun, status: 'completed', hasPublicExecutionSteps: false }, '你好！')
  await render()
  expect(publicBubbles()).toHaveLength(1)
  expect(publicBubbles()[0]).toBe(bubble)
  expect(row.querySelector('.message-meta-bottom')).toBe(meta)
  expect(meta.querySelector('.shimmer')).toBeNull()
  expect(row.querySelector('[data-slot="message-avatar"]')).toBe(avatar)
  expect(bubble.textContent).toBe('你好！')
  expect(stepToggle()).toBeNull()
  expect(host.querySelector('[aria-label="停止本次执行"]')).toBeNull()
  expect(host.querySelectorAll('[data-reading-message-id="answer"]')).toHaveLength(1)
  expect(bubble.closest('article')).toBe(row)
  await act(async () => root.render(null))
  await render()
  expect(host.querySelector('[data-stream-space]')).toBeNull()
  expect(publicBubbles()[0].textContent).toBe('你好！')
})

test('shows the same footer for API employees and uses their public reply preview as the chat body', async () => {
  const employee = { ...run, responseKind: 'chat' as const }
  setClaudeView(employee)
  props = { ...props, detail: { ...props.detail, replyPreviews: { [employee.id]: '已公开的回复。' } } }
  fixture.evidence = [textEvent('仅在执行详情可见的草稿', 1), toolActivity('check', 'inProgress', 2)]
  await render()
  expect(publicBubbles().map(bubble => bubble.textContent)).toEqual(['已公开的回复。'])
  expect(stepToggle()?.closest('.message-meta-bottom')?.querySelector('time')).toBeNull()
  expect(stepToggle()?.textContent).toContain('正在运行命令')
})

test('keeps Codex child output out of the employee reply and retains its tool in the footer', async () => {
  setClaudeView({ ...claude, backend: { ...claude.backend!, kind: 'codex-local' } })
  const nested = { ...textEvent('子执行内部消息', 1), parentId: 'worker' }
  const call = nativeActivity('command', { type: 'commandExecution', command: 'pwd', status: 'inProgress' }, false)
  fixture.evidence = [nested, { ...toolActivity('command', 'inProgress', 2), ...call }]
  await render()
  expect(publicBubbles()).toHaveLength(0)
  expect(host.textContent).not.toContain('子执行内部消息')
  expect(stepToggle()?.textContent).toContain('正在运行命令')
  await toggleSteps()
  expect(host.querySelectorAll('[data-slot="message-steps-list"] li')).toHaveLength(1)
})

test('keeps the same live indicator between public commentary, a finished tool and the next thinking phase', async () => {
  setClaudeView({ ...claude, hasPublicExecutionSteps: true })
  const note = textEvent('第一份资料拿到了，我再核对一个来源。', 1)
  const tool = toolActivity('fetch', 'inProgress', 2)
  fixture.evidence = [note, { ...tool, deferred: true, payload: { item: { name: 'Bash', input: { program: 'cd' } } } }]
  await render()
  const indicator = stepToggle()!
  const [bubble] = publicBubbles()
  expect(indicator.textContent).toContain('正在使用终端…')
  fixture.evidence = [note, toolActivity('fetch', 'completed', 2)]
  await render()
  expect(stepToggle()).toBe(indicator)
  expect(indicator.textContent).toContain('运行命令 · 等待继续')
  props = { ...props, detail: { ...props.detail, thinkingRunIds: [claude.id] } }
  await render()
  expect(indicator.textContent).toContain('思考中…')
  expect(publicBubbles()[0]).toBe(bubble)
  await toggleSteps()
  expect(indicator.getAttribute('aria-expanded')).toBe('true')
  expect(host.querySelector('[aria-label="停止本次执行"]')).not.toBeNull()
  setClaudeView({ ...claude, hasPublicExecutionSteps: true, status: 'completed', finishedAt: '2026-10-16T00:00:12.000Z' }, '核对完成。')
  await render()
  expect(host.querySelector('.message-steps[data-live]')).toBeNull()
  expect(stepToggle()?.textContent).toMatch(/1 个步骤.*12 秒/)
  expect(publicBubbles().map(el => el.textContent)).toEqual(['第一份资料拿到了，我再核对一个来源。', '核对完成。'])
})

test('keeps all steps under the latest public text, with one stable expanded footer as new tools start', async () => {
  const current = { ...claude, hasPublicExecutionSteps: true }
  const reason = { ...textEvent('', 1), id: 'thinking', eventType: 'agent.reasoning.block', deferred: true }
  const search = (id: string, query: string, sequence: number, done: boolean) => ({
    ...toolActivity(id, done ? 'completed' : 'inProgress', sequence),
    ...nativeActivity(id, { name: 'WebSearch', input: { query } }, done), deferred: true,
  })
  const first = search('first', 'AI 行业', 2, false), second = search('second', '南京天气', 3, false)
  const full = { ...reason, payload: { text: '测试用的阶段摘要。' }, deferred: false }
  const request = vi.fn(async (method: string) => method === 'getExecutionContent'
    ? { content: JSON.stringify(full), revision: full.revision } : [])
  props = { ...props, api: { ...props.api, request: request as unknown as typeof props.api.request } }
  setClaudeView(current)
  fixture.evidence = [reason, first, second]
  await render()
  const group = stepToggle()!
  expect(group.textContent).toMatch(/正在搜索网页 · 南京天气.*3 个步骤.*搜索 2 次/)
  await toggleSteps()
  const list = host.querySelector('[data-slot="message-steps-list"]')!
  expect([...list.querySelectorAll('li')].map(row => row.textContent)).toEqual([
    expect.stringContaining('思考过程'), expect.stringContaining('AI 行业'), expect.stringContaining('南京天气'),
  ])
  expect(request.mock.calls.some(([method]) => method === 'getExecutionContent')).toBe(false)
  await act(async () => list.querySelector<HTMLButtonElement>('button[aria-label="思考过程"]')!.click())
  expect(list.textContent).toContain('测试用的阶段摘要。')

  const note = { ...textEvent('我再打开原文核对。', 4), id: 'note', sequence: 4 }
  const lateFirst = { ...search('first', 'AI 行业', 5, true), id: 'terminal-first' }
  fixture.evidence = [reason, first, second, note, lateFirst, toolActivity('next', 'inProgress', 6)]
  await render()
  expect(group.getAttribute('aria-expanded')).toBe('true')
  expect(stepToggle()).toBe(group)
  expect(list.textContent).toContain('南京天气')
  expect(list.querySelectorAll('li')).toHaveLength(4)
  expect(list.querySelectorAll('[aria-label="已完成"]')).toHaveLength(1)
  expect(publicBubbles()[0].compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(stepToggle()?.textContent).toContain('正在运行命令')
  expect(host.querySelectorAll('[aria-label="停止本次执行"]')).toHaveLength(1)
})

test('keeps a queued Claude turn visible and shows a timed interruption even without tool steps', async () => {
  setClaudeView({ ...claude, status: 'queued' })
  await render()
  expect(host.querySelector('.message-steps[data-live] [role="status"]')?.textContent).toBe('等待执行资源')
  expect(host.querySelector('[aria-label="停止本次执行"]')).not.toBeNull()
  setClaudeView({ ...claude, status: 'queued', cancellation: { requestedAt: claude.createdAt, runIds: [claude.id], workIds: [], participants: [] } })
  await render()
  expect(host.querySelector('.message-steps[data-live] [role="status"]')?.textContent).toBe('正在停止…')
  setClaudeView({ ...claude, status: 'interrupted', finishedAt: '2026-10-16T00:00:05.000Z' })
  await render()
  expect(host.querySelector('.message-steps[data-unsuccessful] [role="status"]')?.textContent).toBe('已中断 · 5 秒')
  expect(stepToggle()).toBeNull()
  expect(host.querySelector('[aria-label="停止本次执行"]')).toBeNull()
})

test('keeps both streamed bubbles in place when the published reply arrives before the final evidence update', async () => {
  const current = { ...claude, hasPublicExecutionSteps: true }
  setClaudeView(current)
  const note = { ...textEvent('我先查一下。', 1), id: 'note' }
  const partial = { ...textEvent('今天南京', 3), id: 'final', sequence: 3 }
  const complete = '今天南京多云。'
  fixture.evidence = [note, toolActivity('open-weather', 'completed', 2)]
  await render()
  const [firstBubble] = publicBubbles()
  fixture.evidence = [...fixture.evidence, partial]
  await render()
  const [, lastBubble] = publicBubbles()
  expect(publicBubbles()[0]).toBe(firstBubble)
  setClaudeView({ ...current, status: 'completed' }, complete)
  await render()
  for (const phase of ['publication', 'final evidence']) {
    if (phase === 'final evidence') {
      fixture.evidence = [note, fixture.evidence[1], { ...partial, payload: { text: complete }, revision: 4 }]
      await render()
    }
    const bubbles = publicBubbles()
    expect(bubbles.map(el => el.textContent)).toEqual(['我先查一下。', complete])
    expect(bubbles[0]).toBe(firstBubble)
    expect(bubbles[1]).toBe(lastBubble)
  }
})

test('keeps the visible inline reply while its next revision is being read from paged evidence', async () => {
  const actual = await vi.importActual<typeof import('../apps/electron/src/renderer/components/detail-panel/use-message-reply-evidence')>('../apps/electron/src/renderer/components/detail-panel/use-message-reply-evidence')
  const hook = vi.mocked(useMessageReplyEvidence)
  const original = hook.getMockImplementation()!
  hook.mockImplementation(actual.useMessageReplyEvidence)
  try {
    const inline = textEvent('已经显示的段落。', 1)
    const text = '已经显示的段落。新段落。'
    const full = textEvent(text, 2)
    let record = inline
    let notify: Parameters<LoadedChatProps['api']['subscribe']>[0] | undefined
    let finishRead!: (value: { content: string; revision: number }) => void
    const pendingPage = new Promise(resolve => { finishRead = resolve })
    const request = vi.fn(async (method: string) => {
      if (method === 'getExecutionContent') return pendingPage
      if (method === 'listExecutionEvidence') return { items: [record], revision: record.revision }
      return []
    })
    props = { ...props, api: { ...props.api, request: request as typeof props.api.request, subscribe: listener => {
      notify = listener
      return () => {}
    } } }
    setClaudeView(claude)
    await render()
    const [bubble] = publicBubbles()
    expect(bubble.textContent).toBe('已经显示的段落。')
    record = { ...full, deferred: true, payload: {} }
    vi.useFakeTimers()
    try {
      await act(async () => {
        notify?.({ type: 'changed', conversationId: claude.conversationId })
        await vi.advanceTimersByTimeAsync(101)
      })
    } finally { vi.useRealTimers() }
    expect(request).toHaveBeenCalledWith('getExecutionContent', expect.objectContaining({ evidenceId: full.id }))
    expect(publicBubbles()[0]).toBe(bubble)
    expect(bubble.textContent).toBe('已经显示的段落。')
    setClaudeView({ ...claude, status: 'completed' }, text)
    await render()
    expect(publicBubbles()).toHaveLength(1)
    expect(publicBubbles()[0]).toBe(bubble)
    expect(bubble.textContent).toBe(text)
    await act(async () => finishRead({ content: JSON.stringify(full), revision: 2 }))
    expect(publicBubbles()).toHaveLength(1)
    expect(publicBubbles()[0]).toBe(bubble)
    expect(bubble.textContent).toBe(text)
  } finally { hook.mockImplementation(original) }
})

const traceDialog = () => document.querySelector<HTMLElement>('[data-slot="message-trace-dialog"][role="dialog"]')
const pressEscape = async (element: Element) => {
  await act(async () => element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
}

test('keeps commentary and final text in chat and moves live steps into a turn-scoped waterfall after completion and reopening', async () => {
  const current = { ...claude, workId: 'native-tool-work', hasPublicExecutionSteps: true }
  const note = '我先打开南京页面。', answer = '今天南京多云。'
  const firstTools = Array.from({ length: 5 }, (_, n) => toolActivity('step-' + n, n === 3 ? 'failed' : 'completed', n + 1))
  // Older activity records may have a completion event without a measured start.
  firstTools[0].observedTiming = { startedAt: firstTools[0].createdAt, finishedAt: firstTools[0].updatedAt }
  const commentary = { ...textEvent(note, 6), id: 'note', sequence: 6 }
  const reasoning = { ...textEvent('私有模型思考', 10), id: 'thinking', eventType: 'agent.reasoning.block' }
  const fullFailure = { ...firstTools[3], payload: { item: { type: 'commandExecution', name: 'Bash', command: 'step-3', result: 'weather endpoint unavailable', status: 'failed' } } }
  const fetchContent = vi.fn(async (method: string, params: { evidenceId?: string }) =>
    method === 'getExecutionContent' && params.evidenceId === fullFailure.id
      ? { content: JSON.stringify(fullFailure), revision: fullFailure.revision } : [])
  props = { ...props, api: { ...props.api, request: fetchContent as unknown as typeof props.api.request } }
  setClaudeView(current)
  fixture.evidence = [...firstTools, commentary, toolActivity('open-weather', 'inProgress', 7)]
  await render()
  expect(publicBubbles().map(el => el.textContent)).toEqual([note])
  expect(stepToggle()?.getAttribute('aria-expanded')).toBe('false')
  expect(stepToggle()?.textContent).toContain('正在运行命令…')
  const activity = stepToggle()?.closest('.message-meta-bottom')
  expect(activity?.querySelector('time')).toBeNull()
  expect(activity?.textContent).not.toContain('秒')
  expect(activity?.querySelector('.message-step-count.shimmer')).not.toBeNull()
  expect(activity?.querySelector('.message-step-failures.shimmer')).not.toBeNull()
  expect(activity?.closest('.message-row')?.querySelectorAll('.message-avatar-trigger')).toHaveLength(1)
  expect(activity?.closest('[data-stream-space]')).toBeNull()
  const shell = fixture.evidence.at(-1)!
  fixture.evidence = [...fixture.evidence.slice(0, -1), { ...shell, deferred: true, payload: { item: { name: 'Bash', input: { program: 'curl' } } } }]
  await render()
  expect(stepToggle()?.textContent).toContain('正在运行 curl…')
  expect(host.textContent).not.toContain('step-0')
  await toggleSteps()
  expect(host.textContent).toContain('step-0')
  expect(host.querySelectorAll('[data-slot="message-steps-toggle"]')).toHaveLength(1)
  expect(publicBubbles()[0].compareDocumentPosition(stepToggle()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(host.querySelectorAll('[role="img"][aria-label="失败"]')).toHaveLength(1)
  expect(stepToggle()?.getAttribute('aria-expanded')).toBe('true')
  await toggleSteps()
  setClaudeView({ ...current, status: 'waiting_approval' })
  await render()
  expect(host.textContent).toContain('等待批准')
  setClaudeView(current)
  firstTools[3] = { ...firstTools[3], deferred: true }
  fixture.evidence = [...firstTools, reasoning, commentary, toolActivity('open-weather', 'completed', 7), toolActivity('read-weather', 'completed', 8),
    { ...textEvent(answer, 9), id: 'final', sequence: 9 }]
  await render()
  expect(publicBubbles().map(el => el.textContent)).toEqual([note, answer])
  const completed = { ...current, status: 'completed' as const, finishedAt: '2026-10-16T00:00:32.000Z' }
  setClaudeView(completed, answer)
  await render()
  for (const phase of ['completed', 'reopened']) {
    if (phase === 'reopened') {
      await act(async () => root.render(null))
      setClaudeView({ ...completed, hasPublicExecutionSteps: undefined }, answer)
      await render()
    }
    const bubbles = publicBubbles()
    expect(bubbles.map(el => el.textContent)).toEqual([note, answer])
    expect(host.querySelectorAll('[data-reading-message-id="answer"]')).toHaveLength(1)
    expect(host.textContent).not.toContain('step-0')
    const footer = stepToggle()!
    const meta = footer.closest('.message-meta')
    expect(meta).toBe(footer.closest('[data-slot="message-steps-status"]'))
    expect(meta?.firstElementChild?.tagName).toBe('TIME')
    expect(meta?.querySelector('time')?.dateTime).toBe(completed.createdAt)
    expect(meta?.closest('.message-card')).toBeNull()
    expect(host.querySelector('[data-slot="message-steps-list"]')).toBeNull()
    expect(traceDialog()).toBeNull()
    expect(footer.getAttribute('aria-haspopup')).toBe('dialog')
    expect(footer.textContent).toMatch(/8 个步骤.*1.*失败.*32 秒/)
    expect(bubbles[1].compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const trigger = phase === 'completed' ? footer
      : host.querySelector<HTMLButtonElement>('#message-answer .message-tools button[aria-label="查看 员工 的执行过程"]')!
    expect(trigger).not.toBeNull()
    trigger.focus()
    await act(async () => trigger.click())
    const dialog = traceDialog()!
    expect(dialog.getAttribute('data-run-id')).toBe(current.id)
    const toolIds = [...firstTools.map(event => event.id), 'open-weather', 'read-weather']
    const waterfall = dialog.querySelector('[data-slot="trace-waterfall"]')!
    expect(waterfall.textContent).toContain('32000ms')
    const rows = [...waterfall.querySelectorAll<HTMLElement>('[data-node-id]')]
    expect(rows.find(row => row.dataset.nodeId === reasoning.id)?.textContent).toContain('思考')
    const toolRows = rows.filter(row => toolIds.includes(row.dataset.nodeId ?? ''))
    expect(toolRows.map(row => row.dataset.nodeId)).toEqual(toolIds)
    expect(toolRows.filter(row => row.dataset.status === 'completed')).toHaveLength(6)
    expect(toolRows[0].querySelector('[data-slot="trace-duration"]')?.textContent).toBe('500')
    expect(toolRows[1].querySelector('[data-slot="trace-duration"]')?.textContent).toBe('—')
    const failed = toolRows.find(row => row.dataset.status === 'failed')!
    expect(failed.dataset.nodeId).toBe(fullFailure.id)
    expect(document.body.textContent).not.toContain('私有模型思考')
    expect(host.textContent?.match(new RegExp(answer, 'g'))).toHaveLength(1)
    if (phase === 'completed') {
      expect(fetchContent.mock.calls.filter(([method]) => method === 'getExecutionContent')).toHaveLength(0)
      expect(failed.getAttribute('role')).toBe('button')
      await act(async () => failed.click())
      expect(fetchContent).toHaveBeenCalledWith('getExecutionContent', {
        conversationId: current.conversationId, runId: current.id, evidenceId: fullFailure.id, offset: 0,
      })
      const detail = document.querySelector<HTMLElement>('[aria-label="节点详情"]')!
      expect(detail.textContent).toContain('weather endpoint unavailable')
      await pressEscape(detail)
      expect(traceDialog()).toBe(dialog)
      const rootRow = rows[0]
      for (const label of ['收起子步骤', '展开子步骤']) {
        await act(async () => rootRow.click())
        const toggle = [...document.querySelectorAll<HTMLButtonElement>('[aria-label="节点详情"] button')].find(button => button.textContent === label)!
        await act(async () => toggle.click())
        expect(waterfall.querySelectorAll('[data-node-id]')).toHaveLength(label === '收起子步骤' ? 1 : rows.length)
      }
    }
    await pressEscape(dialog)
    // The shared dialog retains the closing portal through its exit transition.
    await act(async () => { await vi.waitFor(() => expect(traceDialog()).toBeNull()) })
    expect(document.activeElement).toBe(trigger)
    expect(publicBubbles()[1]).toBe(bubbles[1])
  }
})

test('keeps a published send_message distinct from later streamed text and drops its repeated block', async () => {
  const current = { ...claude, hasPublicExecutionSteps: true }
  setClaudeView(current, '已经发送', 'native-message-id')
  fixture.evidence = [{ ...textEvent('已经发送', 1), id: 'final' }]
  await render()
  expect(host.textContent?.match(/已经发送/g)).toHaveLength(1)
  fixture.evidence = [...fixture.evidence, { ...textEvent('继续说明', 2), id: 'second', sequence: 2 }]
  await render()
  expect(publicBubbles().map(el => el.textContent)).toEqual(['已经发送', '继续说明'])
  setClaudeView({ ...current, messageId: 'native-message-id', status: 'completed' }, '已经发送')
  await render()
  expect(publicBubbles().map(el => el.textContent)).toEqual(['已经发送', '继续说明'])
})

test.each([
  ['failed', false, '本次回复失败。', '处理失败'],
  ['failed', true, '已有的部分回复', '处理失败'],
  ['cancelled', false, '本次回复已停止。', '已停止'],
] as const)('opens %s error details from the status line in a popover (partial=%s)', async (status, partial, expectedReply, expectedStatus) => {
  const error = status === 'cancelled' ? '用户停止本次原生执行' : '原生输入投递或执行结果仍未知'
  const current = { ...claude, backend: { ...claude.backend!, kind: 'codex-local' as const } }
  setClaudeView(current)
  if (partial) fixture.evidence = [textEvent('已有的部分回复', 1)]
  await render()
  setClaudeView({ ...current, status, finishedAt: current.createdAt, error })
  await render()
  expect(publicBubbles().map(el => el.textContent)).toEqual([expectedReply])
  const meta = host.querySelector('[data-slot="message-steps-status"]')!
  expect(publicBubbles()[0].compareDocumentPosition(meta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(meta.textContent).toContain(expectedStatus)
  const toggle = meta.querySelector<HTMLButtonElement>('[data-slot="message-error-trigger"]')!
  const detail = () => document.querySelector('[data-slot="popover-content"][aria-label="错误详情"]')
  expect(toggle.textContent).toContain(expectedStatus)
  expect(toggle.textContent).toMatch(/错误详情$/)
  expect(detail()).toBeNull()
  await act(async () => toggle.querySelector<HTMLElement>('[role="status"]')!.click())
  expect(toggle.getAttribute('aria-expanded')).toBe('true')
  expect(detail()?.textContent).toBe(error)
  expect(host.contains(detail())).toBe(false)
  expect(host.textContent).not.toContain(error)
  await pressEscape(detail()!)
  expect(toggle.getAttribute('aria-expanded')).toBe('false')
})

test.each(['failed', 'cancelled', 'interrupted'] as const)('retains public commentary and individual tool outcomes for a %s Claude run', async status => {
  const current = { ...claude, hasPublicExecutionSteps: true }
  setClaudeView(current)
  fixture.evidence = [textEvent('检查三个文件', 1), toolActivity('first', 'completed', 2), toolActivity('second', 'inProgress', 3), toolActivity('third', 'failed', 4)]
  await render()
  expect(host.textContent).not.toContain('first')
  await toggleSteps()
  const count = (label: string) => host.querySelectorAll(`[role="img"][aria-label="${label}"]`).length
  expect([count('已完成'), count('执行中'), count('失败')]).toEqual([1, 1, 1])
  setClaudeView({ ...current, status, finishedAt: '2026-10-16T00:00:12Z', error: '连接已中断' })
  await render()
  const meta = host.querySelector('.message-steps[data-unsuccessful] .message-meta-bottom')
  expect(meta?.textContent).toContain(({ failed: '处理失败', cancelled: '已停止', interrupted: '已中断' })[status])
  expect(meta?.textContent).toContain('12 秒')
  expect(host.textContent).toContain('检查三个文件')
  expect(meta?.querySelectorAll('[data-slot="message-steps-toggle"]')).toHaveLength(1)
  expect(host.querySelector('[data-slot="message-steps-list"]')).toBeNull()
  expect(stepToggle()?.getAttribute('aria-haspopup')).toBe('dialog')
  await toggleSteps()
  const dialog = traceDialog()!
  for (const [id, outcome] of [['first', 'completed'], ['second', 'stopped'], ['third', 'failed']]) {
    expect(dialog.querySelector(`[data-slot="trace-waterfall"] [data-node-id="${id}"]`)?.getAttribute('data-status')).toBe(outcome)
  }
})

test('attaches an interrupted turn to its saved partial reply only once', async () => {
  const partial = '我已找到第一份资料。'
  setClaudeView({ ...claude, status: 'interrupted', finishedAt: '2026-10-16T00:00:05Z' }, partial)
  fixture.evidence = [textEvent(partial, 1), toolActivity('read', 'inProgress', 2)]
  await render()
  expect(publicBubbles().map(bubble => bubble.textContent)).toEqual([partial])
  expect(host.querySelectorAll('.message-meta-bottom')).toHaveLength(1)
  expect(stepToggle()?.closest('[data-reading-message-id]')?.getAttribute('data-reading-message-id')).toBe('answer')
  expect(stepToggle()?.textContent).toContain('已中断')
})

test.each(['task', 'employee-task', 'automation'])('keeps %s execution on its original publication path', async kind => {
  setClaudeView({ ...claude, responseKind: kind === 'task' ? 'task' : 'chat' })
  if (kind !== 'task') props = { ...props, detail: { ...props.detail, conversation: { ...props.detail.conversation,
    ...(kind === 'employee-task' ? { employeeTaskId: 'task' } : { purpose: 'automation' }) } } }
  fixture.evidence = [textEvent('任务草稿', 1)]
  await render()
  expect(host.querySelector('.message-bubble')).toBeNull()
  expect(host.querySelector('[data-chat-execution-run]')).not.toBeNull()
  expect(host.textContent).not.toContain('任务草稿')
})

test('keeps early Claude steps and applies a late update at the original position across evidence pages', async () => {
  const { useMessageReplyEvidence } = await vi.importActual<typeof import('../apps/electron/src/renderer/components/detail-panel/use-message-reply-evidence')>('../apps/electron/src/renderer/components/detail-panel/use-message-reply-evidence')
  const tools = Array.from({ length: 26 }, (_, i) => toolActivity('step-' + i, i === 0 ? 'inProgress' : 'completed', i + 1))
  const finished = { ...toolActivity('step-0', 'completed', 1), revision: 27 }
  let notify: Parameters<LoadedChatProps['api']['subscribe']>[0] | undefined
  let allowNext!: () => void
  const waiting = new Promise<void>(resolve => { allowNext = resolve })
  const request = vi.fn(async (_method: string, { afterRevision }: { afterRevision?: number }) => {
    if (afterRevision === undefined) return { items: tools.slice(0, 20), next: 20, revision: 26 }
    if (afterRevision === 20) { await waiting; return { items: tools.slice(20), revision: 26 } }
    return { items: [finished], revision: 27 }
  })
  const api = { ...props.api, request: request as unknown as typeof props.api.request, subscribe: (listener: NonNullable<typeof notify>) => {
    notify = listener
    return () => { notify = undefined }
  } }
  function View() {
    const { events, root: target } = useMessageReplyEvidence(api, claude, true)
    return createElement('div', { ref: target }, events.map(e => createElement('span', { key: e.id, 'data-event': e.id }, e.eventType)))
  }
  vi.useFakeTimers()
  try {
    await act(async () => root.render(createElement(View)))
    expect(request).toHaveBeenCalledTimes(2)
    await act(async () => { notify?.({ type: 'changed', conversationId: claude.conversationId }); await vi.advanceTimersByTimeAsync(101) })
    await act(async () => allowNext())
    const rows = Array.from(host.querySelectorAll('[data-event]'))
    expect(rows.map(row => row.getAttribute('data-event'))).toEqual(tools.map(tool => tool.id))
    expect(rows[0].textContent).toBe('activity.completed')
    expect(request.mock.calls.map(([, query]) => query.afterRevision)).toEqual([undefined, 20, 26])
  } finally { vi.useRealTimers() }
})
