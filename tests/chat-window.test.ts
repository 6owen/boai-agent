// @vitest-environment jsdom
/*
 * [OUTPUT]: 已接收的新问题独立显示临时头像与思考状态，上一轮回复保持原样，正式执行接手后不留占位。
 * [OUTPUT]: 最新可见的员工头像与标题共用会话状态和整页视线，执行卡转为正文后仍跟随，历史头像保留悬停互动。
 * [OUTPUT]: 标题和消息头像打开同一员工资料，加载和暂停时保持同一角色封面。
 * [OUTPUT]: 渠道读尾页期间只接受本会话实时正文；迟到旧页和手动取消仍有独立保护。
 * [OUTPUT]: 恢复已挂载的同一会话时跳过消息入场，新会话就绪仍有过渡。
 * [OUTPUT]: 切换会话立即更换标题状态，隐藏或减少动态时显示静态封面。
 * [OUTPUT]: 2026-11-09任务入口夹具改从标题菜单打开，继续保留主聊天/草稿断言；本轮按用户要求未运行。
 * [OUTPUT]: 主聊天忙碌时消息立即展示且不挂载待发队列；仅任务会话提供队列操作。
 * [OUTPUT]: 恢复任务按钮仅请求右侧导航，主聊天编辑器/消息DOM与草稿保持。
 * [OUTPUT]: 聊天/任务切换共用主区并保留编辑器/草稿/消息DOM；无任务能力的会话没有员工Tabs。
 * [OUTPUT]: 任务标题/要求位于原消息ScrollArea内，不重建输入框或另一套会话滚动区。
 * [OUTPUT]: 当前轮次补充固定run/turn；普通聊天回复期间保留草稿、任务会话沿用排队。跨聊天/多人/材料/失效目标不提供补充入口。
 * [OUTPUT]: 补内容缩短不误翻页、拖动滚动条仍预取及StrictMode初始跟随回归。
 * [OUTPUT]: 使用真实use-stick-to-bottom；模拟浏览器ResizeObserver/rAF交付，覆盖流式阅读、双向滚动及同窗口刷新不重放旧锚点。
 * [OUTPUT]: 补发送后贴底/内容增长/手动滚动/跨会话迟到发送及渠道旧分页竞态回归；组件用例待运行，不代表Electron或E2E验证。
 * [OUTPUT]: 正文和文件各自定位工具栏，同一条逻辑消息只显示一次回执、表情和阅读锚点。
 * [INPUT]: 生产ChatView/PromptBar/MentionInput、真实分页消息与隔离IPC。
 * [OUTPUT]: 同一真实编辑器在会话切换加载/就绪时，contenteditable与无障碍禁用状态必须同步，草稿与DOM保持。
 * [OUTPUT]: 切换/加载保持header/composer节点，旧会话正文立即卸下且不渲染骨架；历史游标去重，草稿撤销不跨会话，保留原消息入场及减少动态效果行为，补页不重播。
 * [POS]: 会话固定布局与消息窗口组件回归，不运行Electron或模型。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新Header，并上浮检查tests/.folder.md。
 */
import { act, createElement as h, createRef, StrictMode, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Conversation, DigitalAgent, Message } from '../packages/shared/src/domain'
import type { ConversationView } from '../packages/shared/src/domain/reading'
import type { ConversationMaterial } from '../packages/shared/src/domain/materials'
import type { DesktopApi } from '../packages/shared/src/ipc'
import { defaultUserProfile } from '../packages/shared/src/domain/profile'
import { ChatView, type ChatViewProps } from '../apps/electron/src/renderer/pages/conversations/-components/chat-view'
import { MentionInput, type MentionInputHandle } from '../apps/electron/src/renderer/pages/conversations/-components/mention-input'
import type { ChatDraft } from '../apps/electron/src/renderer/pages/conversations/presentation'
import { ChannelsTab, type ChannelChatWindow } from '../apps/electron/src/renderer/components/detail-panel/channels-tab'
import { avatarPoster } from '@boai/bot-avatar/assets'
import { visibleAvatarViewport } from './fixtures/avatar-viewport'

const mediaQuery = (matches = false) => ({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() })
let host: HTMLDivElement, root: Root, props: ChatViewProps
const resizeObservers = new Set<{ targets: Set<Element>; callback: ResizeObserverCallback }>()
function resize(element: Element, height: number) {
  for (const observer of resizeObservers) if (observer.targets.has(element)) observer.callback([{ target: element, contentRect: new DOMRect(0, 0, 600, height) } as ResizeObserverEntry], {} as ResizeObserver)
}
const frames = () => act(async () => { await vi.advanceTimersByTimeAsync(80) })
const noop = () => {}
const room = (id: string): Conversation => ({ id, kind: 'direct', employeeChat: id === 'A' ? 'main' : 'topic', title: `会话${id}`, agentIds: ['employee'], workspacePath: `/workspace/${id}`, createdAt: '2026-10-20T00:00:00Z', updatedAt: '2026-10-20T00:00:00Z' }) as Conversation
function view(id: string, start = 1): ConversationView {
  const message: Message = { id: `${id}-${start}`, conversationId: id, sequence: start, senderType: 'user', senderId: 'user', senderName: '我', content: `正文${id}-${start}`, status: 'completed', createdAt: '2026-10-20T00:00:00Z' }
  return { conversation: room(id), messages: [message], runs: [], artifacts: [], messagePage: { conversationId: id, items: [{ messageId: message.id, sequence: start, status: 'available', message }], beforeCursor: { id: message.id, sequence: start }, afterCursor: { id: message.id, sequence: start } }, reading: { id: id, conversationId: id, userId: 'user', epoch: 1, revision: 0, boundary: 0, sparseSeen: [], completionCount: 0, unreadCount: 0, legacyCompletedUnknown: false, anchor: null } }
}
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', vi.fn(() => mediaQuery()))
  resizeObservers.clear()
  vi.stubGlobal('ResizeObserver', class {
    targets = new Set<Element>()
    constructor(public callback: ResizeObserverCallback) { resizeObservers.add(this) }
    observe(element: Element) { this.targets.add(element) }
    unobserve(element: Element) { this.targets.delete(element) }
    disconnect() { this.targets.clear() }
  })
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  Element.prototype.getAnimations = () => []
  Element.prototype.scrollIntoView = () => {}
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList
  Range.prototype.getBoundingClientRect = () => new DOMRect()
  const api = { request: vi.fn(async () => []), subscribe: () => noop } as unknown as DesktopApi
  props = { api, detail: view('A'), conversation: room('A'), loading: false, pageActive: true, snapshot: { conversations: [room('A'), room('B'), room('C')], agents: [{ id: 'employee', name: '同事', active: true, skillIds: [], knowledgeIds: [] } as unknown as DigitalAgent], resources: [], approvals: [], connections: [], dataPath: '', userProfile: defaultUserProfile }, draft: { text: 'A的草稿', mentionIds: [] }, setDraft: noop, busy: false, questionReplies: { values: {} }, artifactActions: { values: {} }, pageEdges: { before: true, after: true }, paging: false, onReading: noop, onLocation: noop, onScrollPosition: noop, onPage: noop, onLatest: async () => false, onConfigureAgent: noop, onManageModels: noop, onDetails: noop, onTrace: noop, onProfile: noop, onFiles: noop, onSend: noop, onSettings: noop, onOpenPath: noop, onEditTitle: noop, onClear: async () => {}, onRetry: noop } as unknown as ChatViewProps
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })
const render = () => act(async () => root.render(h(ChatView, props)))

it('keeps the newest employee portrait in sync with the header across a scheduled run and its answer', async () => {
  visibleAvatarViewport()
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  props.snapshot.agents[0].avatar = { kind: 'preset', id: 'fox' }
  const detail = props.detail!
  const message = { ...detail.messages[0], senderType: 'agent' as const, senderId: props.snapshot.agents[0].id }
  props.detail = { ...detail, messages: [message] }
  await render()

  expect(host.querySelector('.chat-header [aria-label="会话操作"]')).not.toBeNull()
  expect(host.querySelector('[aria-label="预览角色动画"]')).toBeNull()
  expect(host.querySelector('canvas[aria-label="角色动画"]')).toBeNull()
  const header = () => host.querySelector('.chat-header-avatar [data-avatar-state]')?.getAttribute('data-avatar-state')
  const messageAvatars = () => [...host.querySelectorAll('.messages .message-avatar img')].map(img => img.getAttribute('src'))
  const portraits = () => host.querySelectorAll('.messages [data-avatar-mode="message"] bot-avatar[track="hover"]')
  const expectLatest = (state: string) => {
    expect(header()).toBe(state)
    const focused = host.querySelectorAll('.messages .message-avatar [data-avatar-mode="focus"]')
    expect(focused).toHaveLength(1)
    expect(focused[0].getAttribute('data-avatar-state')).toBe(state)
    expect(focused[0].getAttribute('data-bot-avatar')).toBe('nadeshiko')
    expect(focused[0].querySelector('bot-avatar[track="page"]')).not.toBeNull()
    expect(focused[0].querySelector('[data-avatar-effect]')?.getAttribute('data-avatar-effect')).toBe(state === 'idle' ? undefined : state)
    return focused[0]
  }
  const poster = avatarPoster('nadeshiko')
  expect(host.querySelector('.chat-header-avatar + .chat-heading .chat-title')?.textContent).toBe('同事')
  expect(host.querySelector('.chat-header-actions img')).toBeNull()
  expectLatest('idle')
  expect(messageAvatars()).toEqual([poster])
  const origin = { kind: 'automation' as const, automationId: 'plan', occurrenceId: 'daily', name: '每日资讯', authorizedFingerprint: 'fixture' }
  const run = { id: 'run', origin, agentId: props.snapshot.agents[0].id, agentName: '同事', conversationId: 'A', triggerMessageId: message.id, messageId: 'reply', phase: 'execution' as const, createdAt: message.createdAt, toolEvents: [], status: 'running' as const }
  props.detail = { ...detail, runs: [run], thinkingRunIds: [run.id], messages: [message] }
  await render()
  expect(header()).toBe('thinking')
  expect(host.querySelector('.chat-header-avatar [data-avatar-effect]')?.getAttribute('data-avatar-effect')).toBe('thinking')
  expect(host.querySelector('[data-chat-execution-run="run"]')).not.toBeNull()
  expect(messageAvatars()).toEqual([poster, poster])
  expect(portraits()).toHaveLength(1)
  expect(portraits()[0].closest('article')?.id).toBe('message-A-1')
  const execution = expectLatest('thinking')
  expect(execution.closest('article')?.querySelector('[data-chat-execution-run="run"]')).not.toBeNull()
  props.detail = { ...props.detail!, thinkingRunIds: [] }
  await render()
  expect(expectLatest('working')).toBe(execution)
  const answer = { ...message, id: run.messageId, sequence: 2, runId: run.id, content: '今天的资讯', status: 'streaming' as const }
  const items = [...detail.messagePage.items, { messageId: answer.id, sequence: 2, status: 'available' as const, message: answer }]
  props.detail = { ...props.detail!, messages: [message, answer], messagePage: { ...detail.messagePage, items } }
  await render()
  expect(host.querySelector('[data-chat-execution-run="run"]')).toBeNull()
  const latest = expectLatest('working')
  expect(latest.closest('article')?.id).toBe('message-reply')
  expect(portraits()).toHaveLength(1)
  props.detail = { ...props.detail!, messages: [message, { ...answer, status: 'completed' }],
    runs: [{ ...run, status: 'completed', finishedAt: new Date().toISOString() }] }
  await render()
  expect(expectLatest('done')).toBe(latest)
  await act(async () => { vi.advanceTimersByTime(5400) })
  expect(expectLatest('idle')).toBe(latest)
  expect(portraits()).toHaveLength(1)
  props.detail = { ...detail, messages: [{ ...message, status: 'streaming' }] }
  await render()
  expectLatest('working')
  expect(messageAvatars()).toEqual([poster])
  expect(host.querySelectorAll('.messages .boai-bot-stage')).toHaveLength(1)
  props.pageActive = false
  await render()
  expect(header()).toBe('still')
  expect(portraits()).toHaveLength(0)
  expect(host.querySelector('.messages bot-avatar')).toBeNull()
  expect(host.querySelector('.chat-header-avatar img')?.getAttribute('src')).toBe(poster)
  expect(host.querySelector('.chat-header-avatar .boai-bot-stage')).toBeNull()
  expect(messageAvatars()).toEqual([poster])
  props.pageActive = true
  props.conversation = room('B')
  props.snapshot.conversations[1].activity = 'queued'
  await render()
  expect(header()).toBe('thinking')
  expect(host.querySelector('.chat-title')?.textContent).toBe('会话B')
})

function followUpQuestion() {
  visibleAvatarViewport()
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const detail = props.detail!
  const first = { ...detail.messages[0], turnId: 'first', content: 'hi' }
  const previous = { ...first, id: 'previous', sequence: 2, senderType: 'agent' as const, senderId: 'employee', senderName: '同事', content: '我在呢' }
  const question = { ...first, id: 'next', sequence: 3, turnId: 'second', content: '这周有什么科技新闻？' }
  const messages = [first, previous, question]
  const turn = { id: question.turnId, conversationId: 'A', triggerMessageId: question.id, status: 'evaluating' as const,
    generation: 0, createdAt: question.createdAt, modelCalls: 1, publicMessages: 0 }
  const decision = { id: 'decision', conversationId: 'A', agentId: previous.senderId, agentName: previous.senderName,
    triggerMessageId: question.id, turnId: turn.id, messageId: '', phase: 'decision' as const, status: 'running' as const,
    createdAt: question.createdAt, toolEvents: [], progress: [{ id: 'stage:employee_start', kind: 'stage' as const, text: '员工已接收消息，正在处理',
      createdAt: question.createdAt, updatedAt: question.createdAt }] }
  const view: ConversationView = { ...detail, messages, turns: [turn], runs: [decision], messagePage: { ...detail.messagePage,
    items: messages.map(message => ({ messageId: message.id, sequence: message.sequence, status: 'available', message })) } }
  props.detail = view
  return { view, turn, decision, question, previous }
}

it('shows thinking below the newly received question without animating the previous answer or adding a real message', async () => {
  const { view, turn, decision } = followUpQuestion()
  const current = () => host.querySelector('.messages bot-avatar[track="page"]')?.closest('.message-row')
  const last = () => host.querySelector('#message-next')?.nextElementSibling
  await render()
  expect(host.querySelector('#message-next [aria-label="员工已接收这条消息"]')).not.toBeNull()
  expect(host.querySelector('.chat-header-avatar [data-avatar-state="thinking"]')).not.toBeNull()
  expect(current()).toBe(last())
  expect(current()?.querySelector('[role="status"]')?.textContent).toBe('思考中…')
  expect(current()?.querySelector('[data-avatar-state="thinking"]')).not.toBeNull()
  expect(current()?.querySelector('.message-card, [data-chat-execution-run], [role="toolbar"]')).toBeNull()
  expect(host.querySelectorAll('.messages [data-reading-message-id]')).toHaveLength(3)
  expect(host.querySelector('#message-previous bot-avatar[track="hover"]')).not.toBeNull()
  expect(host.querySelector('#message-previous [data-avatar-effect]')).toBeNull()
  expect(host.querySelectorAll('.messages bot-avatar[track="page"]')).toHaveLength(1)
  const pending = current()
  props.detail = { ...view, runs: [{ ...decision, status: 'completed' }] }
  await render()
  expect(current()).toBe(pending)
  const execution = { ...decision, id: 'execution', phase: 'execution' as const, responseKind: 'chat' as const, messageId: 'answer' }
  props.detail = { ...props.detail, turns: [{ ...turn, status: 'responding' }], runs: [...props.detail.runs, execution], thinkingRunIds: [execution.id] }
  await render()
  expect(current()).toBe(last())
  expect(host.querySelectorAll('.messages .message-row.agent')).toHaveLength(2)
  expect(host.querySelectorAll('.messages .message-steps[data-live]')).toHaveLength(1)
  expect(current()?.querySelector('[data-avatar-state="thinking"]')).not.toBeNull()
  props.detail = { ...props.detail, thinkingRunIds: [] }
  await render()
  expect(current()?.querySelector('[role="status"]')?.textContent).toBe('正在处理…')
  const answer = { ...view.messages[1], id: execution.messageId, turnId: turn.id, runId: execution.id, sequence: 4, content: '本周新闻' }
  props.detail = { ...view, runs: [{ ...execution, status: 'completed', finishedAt: new Date().toISOString() }],
    turns: [{ ...turn, status: 'completed', finishedAt: new Date().toISOString() }], messages: [...view.messages, answer],
    messagePage: { ...view.messagePage, items: [...view.messagePage.items, { messageId: answer.id, sequence: 4, status: 'available', message: answer }] } }
  await render()
  expect(current()?.id).toBe('message-answer')
  expect(host.querySelectorAll('.messages .message-row.agent')).toHaveLength(2)
  expect(host.querySelector('.messages .message-steps[data-live]')).toBeNull()
  expect(host.querySelectorAll('.messages [data-reading-message-id]')).toHaveLength(4)
})

it('shows one pending reply for the current trigger only and removes it on cancellation or execution', async () => {
  const { view, turn, decision } = followUpQuestion()
  const pending = () => host.querySelector('#message-next + .message-row.agent')
  props.detail = { ...view, turns: [] }
  await render()
  expect(pending()?.querySelector('[role="status"]')?.textContent).toBe('思考中…')
  props.detail = { ...view, runs: [] }
  await render()
  expect(pending()?.querySelector('[role="status"]')?.textContent).toBe('思考中…')
  props.detail = { ...view, runs: [{ ...decision, status: 'cancelled' }], turns: [{ ...turn, status: 'cancelled' }] }
  await render()
  expect(pending()).toBeNull()
  props.detail = { ...view, turns: [], runs: [{ ...decision, turnId: 'other' }, { ...decision, id: 'memory', phase: 'memory' }] }
  await render()
  expect(pending()).toBeNull()
  props.detail = { ...view, turns: [{ ...turn, status: 'executing' }], runs: [{ ...decision, phase: 'execution', responseKind: 'task', messageId: 'result' }] }
  await render()
  expect(pending()?.querySelector('[data-chat-execution-run]')).not.toBeNull()
  expect(host.querySelectorAll('.messages .message-row.agent')).toHaveLength(2)
})

it('shows a restored pending turn only in the window containing its question', async () => {
  const { view, turn, previous, question } = followUpQuestion()
  props.restoreAnchor = { messageId: previous.id, offset: 0 }
  props.pageEdges = { before: false, after: true }
  props.detail = { ...view, runs: [], messages: view.messages.slice(0, 2),
    messagePage: { ...view.messagePage, items: view.messagePage.items.slice(0, 2) } }
  await render()
  expect(host.querySelector('.messages [data-avatar-mode="focus"]')).toBeNull()
  props.detail = { ...view, runs: [] }
  await render()
  const pending = () => host.querySelector(`#message-${question.id} + [data-slot="pending-reply"]`)
  expect(pending()?.querySelector('[role="status"]')?.textContent).toBe('思考中…')
  props.detail = { ...view, turns: [{ ...turn, status: 'queued', queueRemoved: true }], runs: [] }
  await render()
  expect(pending()).toBeNull()
})

it.each(['direct', 'group'] as const)('keeps only the displayed portrait of a continued %s reply tracking the page', async kind => {
  visibleAvatarViewport()
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const detail = props.detail!
  const first = { ...detail.messages[0], senderType: 'agent' as const, senderId: 'employee', turnId: 'turn' }
  const second = { ...first, id: 'second', sequence: 2 }
  const question = { ...detail.messages[0], id: 'question', sequence: 3 }
  const messages = [first, second, question]
  const conversation = { ...detail.conversation, kind }
  props.conversation = conversation
  props.snapshot.conversations[0] = conversation
  props.detail = { ...detail, conversation, messages, messagePage: { ...detail.messagePage,
    items: messages.map(message => ({ messageId: message.id, sequence: message.sequence, status: 'available', message })) } }
  await render()
  const tracking = () => host.querySelectorAll('.messages bot-avatar[track="page"]')
  expect(host.querySelector('#message-second')?.classList.contains('message-continuation')).toBe(true)
  expect(tracking()).toHaveLength(1)
  expect(tracking()[0].closest('article')?.id).toBe(kind === 'direct' ? 'message-second' : 'message-A-1')
  expect(host.querySelector('#message-question bot-avatar')).toBeNull()

  const run = { id: 'next', conversationId: 'A', agentId: first.senderId, agentName: '同事', triggerMessageId: question.id,
    messageId: 'incoming', createdAt: question.createdAt, phase: 'execution' as const, responseKind: 'chat' as const, status: 'running' as const, toolEvents: [] }
  props.detail = { ...props.detail, runs: [run] }
  await render()
  expect(tracking()).toHaveLength(1)
  const preview = tracking()[0]
  expect(preview.closest('article')).toBe(host.querySelector('.messages .message-row.agent:last-child'))
  expect(tracking()[0].closest('[data-avatar-state]')?.getAttribute('data-avatar-state')).toBe('working')
  expect(host.querySelectorAll('.messages bot-avatar[track="hover"]')).toHaveLength(2)

  const incoming = { ...first, id: run.messageId, sequence: 4, runId: run.id, turnId: 'next' }
  props.detail = { ...props.detail, messages: [...messages, incoming], runs: [{ ...run, status: 'completed', finishedAt: new Date().toISOString() }],
    messagePage: { ...detail.messagePage, items: [...props.detail.messagePage.items, { messageId: incoming.id, sequence: 4, status: 'available', message: incoming }] } }
  await render()
  expect(tracking()).toHaveLength(1)
  expect(host.querySelector('#message-incoming bot-avatar[track="page"]')).toBe(preview)
})

it('distinguishes a restored historical window from one containing the latest reply or a live execution', async () => {
  visibleAvatarViewport()
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const detail = props.detail!
  const message = { ...detail.messages[0], senderType: 'agent' as const, senderId: 'employee' }
  const completion = { messageId: message.id, ordinal: 5, epoch: detail.reading.epoch, contentHash: 'fixture' }
  props.restoreAnchor = { messageId: message.id, offset: 0 }
  props.detail = { ...detail, messages: [message], reading: { ...detail.reading, completionCount: 6 },
    messagePage: { ...detail.messagePage, items: [{ ...detail.messagePage.items[0], message, completion }] } }
  const tracking = () => host.querySelectorAll('.messages bot-avatar[track="page"]')
  await render()
  expect(tracking()).toHaveLength(0)
  expect(host.querySelector('#message-A-1 bot-avatar[track="hover"]')).not.toBeNull()

  const latest = { ...message, id: 'latest', sequence: 2 }
  props.detail = { ...props.detail, messages: [message, latest], messagePage: { ...detail.messagePage, items: [
    ...props.detail.messagePage.items, { messageId: latest.id, sequence: 2, status: 'available', message: latest,
      completion: { ...completion, ordinal: 6, messageId: latest.id } },
  ] } }
  await render()
  expect(tracking()).toHaveLength(1)
  expect(tracking()[0].closest('article')?.id).toBe('message-latest')

  const run = { id: 'task', conversationId: 'A', agentId: message.senderId, agentName: '同事', triggerMessageId: message.id,
    messageId: 'incoming', createdAt: message.createdAt, phase: 'execution' as const, status: 'running' as const, toolEvents: [] }
  for (const source of [{ runs: [run] }, { executionMirrors: [{ run: { ...run, conversationId: 'source' }, triggerMessage: detail.messages[0] }] }]) {
    props.detail = { ...detail, ...source }
    await render()
    expect(tracking()).toHaveLength(1)
    expect(tracking()[0].closest('article')?.querySelector('[data-chat-execution-run="task"]')).not.toBeNull()
  }
})

it('opens the same employee profile from the conversation header and messages, and dismisses it on a room switch', async () => {
  const agent = props.snapshot.agents[0]
  agent.role = '资料研究员'
  props.onConfigureAgent = vi.fn()
  const detail = props.detail!
  props.detail = { ...detail, messages: [{ ...detail.messages[0], senderType: 'agent', senderId: agent.id }] }
  await render()
  const header = () => host.querySelector<HTMLButtonElement>('button.chat-header-avatar')!
  const card = () => document.querySelector<HTMLElement>('.agent-info-popover[data-open]')!
  await act(async () => host.querySelector<HTMLButtonElement>('.messages .message-avatar-trigger')!.click())
  expect(card().querySelector('[data-avatar-mode="focus"]')).not.toBeNull()
  const messageProfile = card().textContent
  await act(async () => card().querySelector('button')!.click())
  await act(async () => header().click())
  expect(card().textContent).toBe(messageProfile)
  expect(card().textContent).toContain('资料研究员')
  props.detail = { ...props.detail!, messages: [{ ...props.detail!.messages[0], status: 'streaming' }] }
  await render()
  expect(header().getAttribute('aria-description')).toBe('会话状态：工作中')
  expect(card().textContent).toBe(messageProfile)
  await act(async () => card().querySelector('button')!.click())
  expect(props.onConfigureAgent).toHaveBeenCalledTimes(2)
  expect(props.onConfigureAgent).toHaveBeenLastCalledWith(agent)
  await act(async () => header().click())
  props.conversation = room('B')
  await render()
  expect(card()).toBeNull()
})

it('gives text and files separate toolbar anchors on a single message and opens the original preview', async () => {
  const detail = props.detail!
  const message = detail.messages[0]
  const file: ConversationMaterial = { id: 'file-a', conversationId: 'A', messageId: message.id, name: '笔记.md', format: 'markdown', size: 800, status: 'ready', authorizedAgentIds: [], revision: 1, parseVersion: 'text-v1', createdAt: message.createdAt }
  detail.materials = [file]
  message.materialIds = [file.id]
  message.reactions = [{ senderId: 'user', senderName: '我', emoji: '👍' }]
  props.onPreviewMaterial = vi.fn()
  await render()
  const row = host.querySelector(`[data-reading-message-id="${message.id}"]`)!
  const text = row.querySelector('.message-card')!
  expect(text.textContent).toContain(message.content)
  expect(host.querySelectorAll('[data-reading-message-id]')).toHaveLength(1)
  const [textRow, fileRow] = row.querySelectorAll('.message-parts > .message-content-space')
  expect(textRow.contains(text)).toBe(true)
  expect(textRow.querySelectorAll('[role=toolbar]')).toHaveLength(1)
  expect(fileRow.querySelectorAll('[role=toolbar]')).toHaveLength(1)
  expect(row.querySelectorAll('.message-reactions')).toHaveLength(1)
  expect(row.querySelectorAll('.message-receipt')).toHaveLength(1)
  expect(fileRow.querySelector(':scope > .message-receipt')).not.toBeNull()
  const card = row.querySelector<HTMLButtonElement>('[aria-label="预览材料 笔记.md"]')!
  expect(card.querySelector('[data-slot="attachment-media"] .i-devicon-markdown')).not.toBeNull()
  expect(card.querySelector('[data-slot="attachment-title"]')?.textContent).toBe('笔记.md')
  expect(card.querySelector('[data-slot="attachment-description"]')?.textContent).toBe('Markdown · 800 B')
  expect(card.textContent).toBe('笔记.mdMarkdown · 800 B')
  expect(fileRow.contains(card)).toBe(true)
  await act(async () => card.click())
  expect(props.onPreviewMaterial).toHaveBeenCalledWith(detail.materials[0])
  message.content = ''
  props = { ...props, detail: { ...detail, messages: [...detail.messages], messagePage: { ...detail.messagePage, items: [...detail.messagePage.items] } } }
  await render()
  expect(row.querySelector('.message-bubble')).toBeNull()
  expect(row.querySelectorAll('[role=toolbar]')).toHaveLength(1)
  expect(row.querySelector('[data-material-id="file-a"]')).not.toBeNull()
})
it.each([false, true])('shows queued turns as received IM messages only outside task sessions (task=%s)', async task => {
  const detail = view('A')
  if (task) detail.conversation.employeeTaskId = 'assignment'
  const message = detail.messages[0]
  message.turnId = 'queued-turn'
  detail.turns = [{ id: 'queued-turn', conversationId: 'A', triggerMessageId: message.id, status: 'queued', generation: 0, createdAt: message.createdAt, modelCalls: 0, publicMessages: 0 }]
  const request = vi.fn(async (method: string) => method === 'listConversationQueue' ? { items: [{ id: 'queued-turn', conversationId: 'A', revision: 0, content: message.content, createdAt: message.createdAt, attachmentCount: 0 }] } : [])
  props = { ...props, detail, conversation: detail.conversation, api: { ...props.api, request } as unknown as DesktopApi, onSend: vi.fn() }
  await render()
  const queue = host.querySelector('[aria-label="待发送消息队列"]')
  expect(Boolean(queue)).toBe(task)
  expect(Boolean(host.querySelector(`[data-reading-message-id="${message.id}"]`))).toBe(!task)
  expect(request.mock.calls.some(([method]) => method === 'listConversationQueue')).toBe(task)
  if (task) {
    expect(queue?.textContent).toContain(message.content)
    expect(queue?.querySelector('[aria-label="立即发送"]')).not.toBeNull()
  }
  await act(async () => enter())
  expect(props.onSend).toHaveBeenCalledTimes(task ? 1 : 0)
})
it('opens employee tasks from the header menu without replacing the main chat or draft', async () => {
  props.onTasks = vi.fn()
  await render()
  const editor = host.querySelector('[role=textbox]'), viewport = host.querySelector('.messages')
  expect([...host.querySelectorAll('.chat-header button')].some(node => node.textContent === '任务')).toBe(false)
  const trigger = host.querySelector<HTMLButtonElement>('[aria-label="会话操作"]')!
  vi.spyOn(trigger, 'getClientRects').mockReturnValue([new DOMRect(0, 0, 28, 28)] as unknown as DOMRectList)
  await act(async () => trigger.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })))
  await frames()
  await act(async () => [...document.querySelectorAll<HTMLElement>('[role=menuitem]')].find(node => node.textContent === '任务')!.click())
  await frames()
  expect(props.onTasks).toHaveBeenCalledOnce()
  expect(host.querySelector('[role=textbox]')).toBe(editor)
  expect(editor?.textContent).toContain('A的草稿')
  expect(host.querySelector('.messages')).toBe(viewport)
  expect(host.querySelector('[aria-label="员工视图"]')).toBeNull()
})
it('keeps task introduction in the original message scroller and preserves the composer when it changes', async () => {
  props.hideHeader = true
  props.historyHeader = h('section', { 'data-task-summary': true }, '任务要求')
  await render()
  const viewport = host.querySelector('.messages'), editor = host.querySelector('[role=textbox]')
  expect(viewport?.querySelector('[data-task-summary]')?.textContent).toBe('任务要求')
  props.historyHeader = undefined
  await render()
  expect(host.querySelector('.messages')).toBe(viewport)
  expect(host.querySelector('[role=textbox]')).toBe(editor)
  expect(host.querySelector('[data-task-summary]')).toBeNull()
})
const finishReveal = (element: Element) => {
  const event = new Event('transitionend', { bubbles: true })
  Object.defineProperty(event, 'propertyName', { value: 'opacity' })
  element.dispatchEvent(event)
}
const enter = () => host.querySelector('[role=textbox]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }))
function viewportGeometry() {
  const viewport = host.querySelector<HTMLElement>('.messages')!
  let height = 1400, top = 350
  Object.defineProperties(viewport, {
    clientHeight: { configurable: true, get: () => 300 },
    scrollHeight: { configurable: true, get: () => height },
    scrollTop: { configurable: true, get: () => Math.min(top, height - 300), set: (value: number) => { top = Math.max(0, Math.min(value, height - 300)) } },
  })
  viewport.getBoundingClientRect = () => new DOMRect(0, 0, 600, 300)
  const rows = () => { for (const row of viewport.querySelectorAll<HTMLElement>('[data-reading-message-id]')) row.getBoundingClientRect = () => new DOMRect(0, -viewport.scrollTop, 600, height) }
  rows()
  viewport.style.overflow = 'auto'
  return { viewport, rows, height: (value: number) => { height = value }, notify: () => { resize(viewport.firstElementChild!, height); resize(viewport, 300) }, scroll: () => viewport.dispatchEvent(new Event('scroll')) }
}
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { promise, resolve }
}

it('returns from restored history to the latest window on dispatch and follows growing replies until the user scrolls up', async () => {
  const onLatest = vi.fn(async (_isCurrent: () => boolean) => true), onLocation = vi.fn()
  props = { ...props, detail: view('A', 50), restoreAnchor: { messageId: 'A-50', offset: 350 }, onLatest, onLocation, onSend: onDispatch => onDispatch?.() }
  await render()
  const geometry = viewportGeometry()
  props = { ...props, detail: view('A', 50) }; await render()
  await act(async () => geometry.notify()); await frames()
  expect(geometry.viewport.scrollTop).toBe(350)
  await act(async () => enter()); await frames()
  expect(onLatest).toHaveBeenCalledTimes(1)
  expect(onLatest.mock.calls[0]![0]()).toBe(true)
  expect(onLocation).toHaveBeenCalledWith(undefined, true)
  expect(geometry.viewport.scrollTop).toBe(1099)

  // The server returns the actual tail, not the bottom of the old history page.
  geometry.height(1800)
  props = { ...props, detail: view('A', 1000) }; await render(); geometry.rows()
  await act(async () => geometry.notify()); await frames()
  expect(geometry.viewport.scrollTop).toBe(1499)
  // A layout-induced scroll event before React/ResizeObserver must not turn following off.
  geometry.height(2200)
  await act(async () => { geometry.scroll(); geometry.notify() }); await frames()
  props = { ...props, detail: view('A', 1000) }; await render()
  expect(geometry.viewport.scrollTop).toBe(1899)

  await act(async () => {
    geometry.viewport.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: -20 }))
    geometry.viewport.scrollTop -= 40; geometry.scroll()
  })
  expect(onLatest.mock.calls[0]![0]()).toBe(false)
  geometry.height(2500)
  props = { ...props, detail: view('A', 1000) }; await render()
  await act(async () => geometry.notify()); await frames()
  expect(geometry.viewport.scrollTop).toBe(1859)
  expect(onLocation.mock.calls.at(-1)?.[1]).toBe(false)
})

it('keeps history when sending is rejected locally and ignores a delayed dispatch from a different conversation', async () => {
  let dispatch: (() => void) | undefined
  const onLatest = vi.fn(async () => true)
  props = { ...props, detail: view('A', 50), restoreAnchor: { messageId: 'A-50', offset: 350 }, onLatest, onSend: callback => { dispatch = callback } }
  await render()
  const { viewport } = viewportGeometry()
  props = { ...props, detail: view('A', 50) }; await render()
  await act(async () => enter())
  expect(dispatch).toBeTypeOf('function')
  expect(onLatest).not.toHaveBeenCalled()
  expect(viewport.scrollTop).toBe(350)
  props = { ...props, conversation: room('B'), detail: view('B'), restoreAnchor: undefined }; await render()
  await act(async () => dispatch?.())
  expect(onLatest).not.toHaveBeenCalled()
})

it('cancels a pending tail jump on manual scrolling and still allows paging forward from the old window', async () => {
  const tail = deferred<boolean>(), onPage = vi.fn(), onLatest = vi.fn((_isCurrent: () => boolean) => tail.promise)
  props = { ...props, detail: view('A', 50), restoreAnchor: { messageId: 'A-50', offset: 350 }, onPage, onLatest, onSend: dispatch => dispatch?.() }
  await render()
  const geometry = viewportGeometry()
  props = { ...props, detail: view('A', 50) }; await render()
  await act(async () => enter())
  await act(async () => {
    geometry.viewport.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: -100 }))
    geometry.viewport.scrollTop = 700; geometry.scroll()
  })
  expect(onLatest.mock.calls[0]![0]()).toBe(false)
  await act(async () => tail.resolve(false))
  await act(async () => {
    geometry.viewport.scrollTop = 1100; geometry.scroll()
  })
  expect(onPage.mock.calls).toEqual([['after']])
})

it('treats an upward scrollbar movement as manual reading and leaves it in place on new content', async () => {
  props = { ...props, onLatest: async () => true, onSend: dispatch => dispatch?.() }
  await render()
  const geometry = viewportGeometry()
  await act(async () => enter()); await frames()
  await act(async () => { geometry.scroll() }); await frames()
  await act(async () => { geometry.viewport.scrollTop = 900; geometry.scroll() }); await frames()
  geometry.height(1700)
  props = { ...props, detail: view('A') }; await render()
  await act(async () => geometry.notify()); await frames()
  expect(geometry.viewport.scrollTop).toBe(900)
})

it.each([false, true])('loads the channel tail without an old focus and rejects obsolete pages (manual cancellation: %s)', async cancel => {
  const older = deferred<ConversationView>(), tail = deferred<ConversationView>()
  const request = vi.fn(async (method: string, input: { before?: unknown; aroundMessageId?: string }) => {
    if (method !== 'getConversationView') throw new Error(`Unexpected request: ${method}`)
    if (input.before) return older.promise
    if (input.aroundMessageId) return view('A', 50)
    return tail.promise
  })
  const listeners = new Set<Parameters<DesktopApi['subscribe']>[0]>()
  const subscribe: DesktopApi['subscribe'] = listener => {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }
  let chat!: ChannelChatWindow
  await act(async () => root.render(h(ChannelsTab, {
    api: { request, subscribe } as unknown as DesktopApi,
    agent: props.snapshot.agents[0]!, active: true, chatActive: true, internal: true, onMaterials: noop,
    target: { type: 'channels', id: 'employee', conversationId: 'A', requestId: 'panel', focusMessage: { id: 'A-50', requestId: 'focus' } },
    listProps: { snapshot: { ...props.snapshot, conversations: [{ ...room('A'), purpose: 'channel-internal' }] } } as ComponentProps<typeof ChannelsTab>['listProps'],
    renderChat: value => { chat = value; return h('div', null, value.detail.messages.map(message => message.content).join(',')) },
  })))
  expect(chat.detail.messages[0]!.id).toBe('A-50')
  await act(async () => chat.onPage('before'))
  expect(chat.paging).toBe(true)
  let current = true, loading!: Promise<boolean>
  await act(async () => { loading = chat.onLatest(() => current) })
  expect(chat.paging).toBe(false)
  expect(request.mock.calls.at(-1)?.[1]).toEqual({ conversationId: 'A', limit: 80, aroundMessageId: undefined })
  await act(async () => {
    for (const listener of listeners) {
      listener({ type: 'message', message: { ...view('A', 1000).messages[0]!, content: '实时正文', status: 'streaming' } })
      listener({ type: 'message', message: { ...view('B', 1000).messages[0]!, content: '其他会话正文', status: 'streaming' } })
    }
  })
  if (cancel) { current = false; chat.onLocation('A-50', false, 350) }
  await act(async () => { tail.resolve(view('A', 1000)); expect(await loading).toBe(!cancel) })
  await act(async () => older.resolve(view('A', 10)))
  expect(chat.detail.messages[0]!.id).toBe(cancel ? 'A-50' : 'A-1000')
  expect(chat.detail.messages[0]!.content).toBe(cancel ? '正文A-50' : '实时正文')
  expect(chat.detail.messages.every(message => message.conversationId === 'A')).toBe(true)
  expect(chat.paging).toBe(false)
})

it('keeps header, composer and editor nodes through switching and loading without displaying the previous conversation', async () => {
  await render()
  const header = host.querySelector('.chat-header'), composer = host.querySelector('.composer-wrap'), editor = host.querySelector('[role=textbox]')
  expect(host.textContent).toContain('正文A-1')
  expect(editor?.getAttribute('contenteditable')).toBe('true')
  expect(editor?.getAttribute('aria-disabled')).toBe('false')
  props = { ...props, detail: null, conversation: room('B'), loading: true, draft: { text: 'B的草稿', mentionIds: [] } }
  await render()
  expect(host.querySelector('.chat-header')).toBe(header)
  expect(host.querySelector('.composer-wrap')).toBe(composer)
  expect(host.querySelector('[role=textbox]')).toBe(editor)
  expect(header?.textContent).toContain('会话B')
  expect(editor?.textContent).toBe('B的草稿')
  expect(editor?.getAttribute('contenteditable')).toBe('true')
  expect(editor?.getAttribute('aria-disabled')).toBe('false')
  expect(host.textContent).not.toContain('正文A-1')
  expect(host.querySelector('.chat-messages-transition')?.getAttribute('aria-busy')).toBe('true')
  props = { ...props, detail: view('B'), loading: false }
  await render()
  expect(host.querySelector('.chat-header')).toBe(header)
  expect(host.querySelector('.composer-wrap')).toBe(composer)
  expect(host.querySelector('[role=textbox]')).toBe(editor)
  expect(host.textContent).toContain('正文B-1')
  expect(editor?.getAttribute('contenteditable')).toBe('true')
  expect(editor?.getAttribute('aria-disabled')).toBe('false')
  const content = host.querySelector('.chat-messages-content')!
  expect(content.classList.contains('settings-page-transition')).toBe(true)
  expect(content.classList.contains('t-panel-slide')).toBe(true)
  expect(content.getAttribute('data-open')).toBe('true')
  await act(async () => vi.advanceTimersByTimeAsync(1000))
  expect(content.getAttribute('data-settled')).toBe('false')
  finishReveal(content)
  expect(content.getAttribute('data-settled')).toBe('true')
})

it('restores the same chat without replaying its message reveal', async () => {
  await render()
  const content = host.querySelector('.chat-messages-content')!
  const editor = host.querySelector('[role=textbox]')!
  expect(content.getAttribute('data-settled')).toBe('false')

  props = { ...props, pageActive: false }
  await render()
  expect(content.getAttribute('data-settled')).toBe('true')
  props = { ...props, pageActive: true, detail: view('A') }
  await render()
  expect(host.querySelector('.chat-messages-content')).toBe(content)
  expect(host.querySelector('[role=textbox]')).toBe(editor)
  expect(editor.textContent).toBe('A的草稿')
  expect(content.getAttribute('data-settled')).toBe('true')

  props = { ...props, conversation: room('B'), detail: null, loading: true }
  await render()
  props = { ...props, detail: view('B'), loading: false }
  await render()
  expect(content.getAttribute('data-settled')).toBe('false')
  finishReveal(content)
  expect(content.getAttribute('data-settled')).toBe('true')
})

it('rejects a late view for another conversation and hides the prior reveal immediately', async () => {
  await render()
  props = { ...props, conversation: room('B'), detail: view('A'), loading: true }
  await render()
  props = { ...props, conversation: room('C'), detail: view('C'), loading: false }
  await render()
  props = { ...props, detail: null, loading: true }
  await render()
  await act(async () => vi.advanceTimersByTimeAsync(500))
  expect(host.querySelector<HTMLElement>('.chat-messages-content')?.hidden).toBe(true)
  expect(host.querySelector('.chat-history-skeleton')).toBeNull()
  expect(host.querySelector('.chat-header')?.textContent).toContain('会话C')
  expect(host.textContent).not.toMatch(/正文[ABC]-1/)
  expect(host.querySelector('.chat-history-retry')).toBeNull()
})

it('loads the next older page once per cursor and leaves the message viewport mounted', async () => {
  const onPage = vi.fn()
  props = { ...props, detail: view('A', 50), onPage }
  await render()
  const viewport = host.querySelector<HTMLElement>('.messages')!
  const content = host.querySelector('.chat-messages-content')!
  finishReveal(content)
  Object.defineProperties(viewport, { clientHeight: { configurable: true, value: 300 }, scrollHeight: { configurable: true, value: 1000 } })
  viewport.scrollTop = 200
  const older = () => viewport.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: -20 }))
  await act(async () => { older(); older() })
  expect(onPage.mock.calls).toEqual([['before']])
  props = { ...props, paging: true }
  await render()
  expect(host.querySelector('[role=status]')?.textContent).toContain('正在载入更多消息')
  await act(async () => older())
  expect(onPage).toHaveBeenCalledTimes(1)
  props = { ...props, detail: view('A', 10), paging: false }
  await render()
  expect(host.querySelector('.messages')).toBe(viewport)
  expect(host.querySelector('.chat-messages-content')).toBe(content)
  expect(content.getAttribute('data-settled')).toBe('true')
  viewport.scrollTop = 200
  await act(async () => older())
  expect(onPage.mock.calls).toEqual([['before'], ['before']])
})

it('retains the editor DOM but clears undo history when its conversation scope changes', async () => {
  const ref = createRef<MentionInputHandle>()
  let scope = 'A', draft: ChatDraft = { text: '', mentionIds: [] }
  const draw = () => root.render(h(MentionInput, { ref, scope, draft, placeholder: '', onChange: value => { draft = value; draw() }, onSelection: noop, onKeyDown: noop, onComposing: noop }))
  await act(async () => draw())
  await act(async () => ref.current!.replace({ start: 0, end: 0 }, 'A的内容'))
  const editor = host.querySelector<HTMLElement>('[role=textbox]')!
  expect(editor.textContent).toBe('A的内容')
  scope = 'B'; draft = { text: '', mentionIds: [] }
  await act(async () => draw())
  expect(host.querySelector('[role=textbox]')).toBe(editor)
  await act(async () => editor.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ', ctrlKey: true, bubbles: true })))
  expect(editor.textContent).toBe('')
  expect(draft.text).toBe('')
  await act(async () => ref.current!.replace({ start: 0, end: 0 }, 'B的新内容'))
  expect(draft.text).toBe('B的新内容')
  await act(async () => editor.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ', ctrlKey: true, bubbles: true })))
  expect(editor.textContent).toBe('')
  expect(draft.text).toBe('')
})

it('uses the shared contact reveal without replay when reduced motion is requested', async () => {
  vi.stubGlobal('matchMedia', vi.fn(() => mediaQuery(true)))
  await render()
  const content = host.querySelector('.chat-messages-content')!
  expect(content.getAttribute('data-open')).toBe('true')
  expect(content.getAttribute('data-settled')).toBe('true')
  expect(content.getAttribute('style')).toBeNull()
})

it('does not replay an older anchor while a native scroll is between events and the same message window refreshes', async () => {
  props = { ...props, restoreAnchor: { messageId: 'A-1', offset: 350 } }
  await render()
  const geometry = viewportGeometry()
  await act(async () => { geometry.scroll() }); await frames()
  // A compositor scroll can move before the coalesced scroll event reaches React.
  geometry.viewport.scrollTop = 700
  props = { ...props, detail: view('A') }; await render()
  expect(geometry.viewport.scrollTop).toBe(700)
  geometry.viewport.scrollTop = 200
  props = { ...props, detail: view('A') }; await render()
  expect(geometry.viewport.scrollTop).toBe(200)
})

it('does not prefetch history when a reply shrinks at the bottom, but does prefetch after an upward scrollbar drag', async () => {
  const onPage = vi.fn()
  props = { ...props, onPage, onLatest: async () => true, onSend: dispatch => dispatch?.() }
  await render()
  const geometry = viewportGeometry()
  await act(async () => { geometry.notify(); enter() }); await frames()
  await act(async () => geometry.scroll()); await frames()
  geometry.height(400)
  await act(async () => { geometry.scroll(); geometry.notify() }); await frames()
  expect(onPage).not.toHaveBeenCalled()
  geometry.height(2000)
  await act(async () => geometry.notify()); await frames()
  await act(async () => geometry.scroll()); await frames()
  await act(async () => { geometry.viewport.scrollTop = 0; geometry.scroll() }); await frames()
  expect(onPage.mock.calls).toEqual([['before']])
})

it('follows the initial latest window under the development StrictMode lifecycle', async () => {
  await act(async () => root.render(h(StrictMode, null, h(ChatView, props))))
  const geometry = viewportGeometry()
  await act(async () => geometry.notify()); await frames()
  expect(geometry.viewport.scrollTop).toBe(1099)
})


it('submits explicit steering to the current native turn and preserves the draft when Enter is pressed during a reply', async () => {
  const onSend = vi.fn()
  const run = { id: 'native-run', agentId: 'employee', status: 'running', backend: { kind: 'codex-local', canSteer: true, turnId: 'native-turn' } } as ConversationView['runs'][number]
  props = { ...props, onSend, detail: { ...view('A'), runs: [run] } }
  await render()
  await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="补充到当前执行"]')!.click())
  expect(onSend).toHaveBeenLastCalledWith(expect.any(Function), { runId: run.id, turnId: run.backend!.turnId })
  await act(async () => enter())
  expect(onSend).toHaveBeenCalledTimes(1)
  const base = props
  const variants: Partial<ChatViewProps>[] = [
    { detail: { ...view('A'), runs: [{ ...run, status: 'completed' }] } },
    { detail: { ...view('A'), runs: [{ ...run, backend: { ...run.backend!, kind: 'claude-local' } }] } },
    { detail: { ...view('A'), runs: [run, { ...run, id: 'another', agentId: 'other' }] } },
    { draft: { ...base.draft, text: '' } },
    { draft: { ...base.draft, mentionIds: ['employee', 'other'] } },
    { draft: { ...base.draft, replyId: 'A-1' } },
    { draft: { ...base.draft, materials: [{ id: 'upload', requestId: 'upload-request', status: 'preparing', name: 'file.txt' }] as ChatDraft['materials'] } },
    { conversation: room('B'), detail: view('B') },
  ]
  for (const variant of variants) { props = { ...base, ...variant }; await render(); expect(host.querySelector('[aria-label="补充到当前执行"]')).toBeNull() }
})

it.each([false, true])('keeps the composer and individual stops in sync (group=%s)', async group => {
  const conversation = { ...room('A'), kind: group ? 'group' as const : 'direct' as const, agentIds: group ? ['employee', 'other'] : ['employee'] }
  const detail = { ...view('A'), conversation }
  const runs = conversation.agentIds.map((id, i) => ({
    id: `run-${id}`, agentId: id, agentName: id, conversationId: 'A', triggerMessageId: 'A-1', messageId: `reply-${i}`,
    phase: 'execution' as const, responseKind: 'chat' as const, status: 'running' as const, createdAt: detail.messages[0].createdAt, toolEvents: [],
  }))
  let release!: () => void
  const request = vi.fn(async (method: string) => {
    if (method === 'cancelRun' || method === 'cancelRunExecution') await new Promise<void>(resolve => { release = resolve })
    if (method === 'listExecutionEvidence') return { items: [], revision: 0 }
    return []
  })
  const stopLabel = group ? '停止全部回复' : '停止回复'
  const button = (label: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
  props = { ...props, api: { ...props.api, request: request as DesktopApi['request'] }, conversation, detail: { ...detail, runs } }
  await render()
  expect(button('发送消息')).toBeNull()
  const card = button('停止本次执行')!
  await act(async () => card.click())
  expect(request).toHaveBeenCalledWith('cancelRunExecution', { conversationId: 'A', runId: runs[0].id })
  expect(button(stopLabel)!.disabled).toBe(!group)
  await act(async () => release())
  if (group) {
    props.detail = { ...detail, runs: [{ ...runs[0], status: 'cancelled' }, runs[1]] }
    await render()
    expect(button(stopLabel)!.disabled).toBe(false)
    await act(async () => { button(stopLabel)!.click(); button(stopLabel)!.click() })
    expect(request.mock.calls.filter(([method]) => method === 'cancelRun')).toHaveLength(1)
    expect(request).toHaveBeenCalledWith('cancelRun', { conversationId: 'A' })
    expect(button('停止本次执行')!.disabled).toBe(true)
    await act(async () => release())
  } else {
    await act(async () => button(stopLabel)!.click())
    expect(card.disabled).toBe(true)
    expect(request.mock.calls.filter(([method]) => method === 'cancelRunExecution')).toHaveLength(2)
    await act(async () => release())
  }
  props.detail = { ...detail, runs: runs.map(run => ({ ...run, status: 'cancelled' })) }
  await render()
  expect(button(stopLabel)).toBeNull()
  expect(button('发送消息')!.disabled).toBe(false)
})

it('can stop group scheduling before an employee run exists and restores Send after the host stops the turn', async () => {
  const conversation = { ...room('A'), kind: 'group' as const }
  const detail = { ...view('A'), conversation }
  const turn = { id: 'group-turn', conversationId: 'A', triggerMessageId: 'A-1', status: 'evaluating' as const, generation: 0, createdAt: conversation.createdAt, modelCalls: 0, publicMessages: 0 }
  props = { ...props, conversation, detail: { ...detail, turns: [turn] } }
  await render()
  expect(host.querySelectorAll('#message-A-1 + [data-slot="pending-reply"] .group-avatar')).toHaveLength(1)
  expect(host.querySelector('[data-slot="pending-reply"] [role="status"]')?.textContent).toBe('思考中…')
  await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="停止全部回复"]')!.click())
  expect(props.api.request).toHaveBeenCalledWith('cancelRun', { conversationId: 'A' })
  props.detail = { ...detail, turns: [{ ...turn, status: 'cancelled' }] }
  await render()
  expect(host.querySelector('[data-slot="pending-reply"]')).toBeNull()
  expect(host.querySelector('[aria-label="发送消息"]')).not.toBeNull()
})
