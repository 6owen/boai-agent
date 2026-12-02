// @vitest-environment jsdom
/*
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

const run: AgentRun = { id: 'run', agentId: 'employee', agentName: '员工', phase: 'execution', responseKind: 'task', conversationId: 'chat', triggerMessageId: 'question', messageId: 'answer', status: 'running', createdAt: '2026-10-16T00:00:00Z', toolEvents: [] }
type LoadedChatProps = ComponentProps<typeof ChatView> & { detail: NonNullable<ComponentProps<typeof ChatView>['detail']> }
let host: HTMLDivElement, root: Root, props: LoadedChatProps
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  fixture.evidence = []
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

test.each(['failed', 'cancelled', 'interrupted'] as const)('retains %s execution content at its original message without persistent action buttons', async status => {
  const trigger = { id: 'question', conversationId: 'chat', senderType: 'user' as const, senderId: 'user', senderName: '我', content: '统计周报', status: 'completed' as const, sequence: 1, createdAt: run.createdAt }
  const request = vi.fn(async (_method: string) => undefined)
  props = { ...props, api: { ...props.api, request: request as typeof props.api.request }, detail: { ...props.detail, runs: [{ ...run, workId: 'old-work', status, error: '网络断开' }], messages: [trigger], messagePage: { ...props.detail.messagePage, items: [{ messageId: trigger.id, sequence: 1, status: 'available', message: trigger }] } } }
  fixture.evidence = [textEvent('已经整理第一部分周报', 1)]
  await render()
  expect(host.querySelectorAll('[data-chat-execution-run]')).toHaveLength(1)
  await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="展开处理过程"]')!.click())
  expect(host.textContent).toContain('已经整理第一部分周报')
  expect(host.textContent).not.toContain('已有过程保留')
  expect(host.textContent).not.toContain('已取消 ·')
  expect(host.querySelector('[data-chat-execution-run]')?.classList.contains('w-full')).toBe(true)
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
  await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="展开处理过程"]')!.click())
  expect(host.textContent).toContain('已读取的周报统计过程')
  expect(fixture.source).toBe('task-chat')
  for (const label of ['继续', '查看', '任务结果']) expect([...host.querySelectorAll('button')].map(button => button.textContent)).not.toContain(label)
  expect(request.mock.calls.filter(([method]) => method === 'sendMessage' || method === 'getTaskResult')).toHaveLength(0)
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


test('keeps the execution card width rule when its content collapses after failure', async () => {
  fixture.evidence = [textEvent('仍在处理的内容', 1)]
  await render()
  const before = host.querySelector('[data-chat-execution-run]')!.className
  props = { ...props, detail: { ...props.detail, runs: [{ ...run, status: 'failed', error: '网络断开' }] } }
  await render()
  expect(host.querySelector('[data-chat-execution-run]')!.className).toBe(before)
  expect(before).toContain('w-full')
  expect(before).not.toContain('w-fit')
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
  expect(receipt()).toBe('已发送，等待员工处理')
  const backend = { ...claude.backend!, sessionInputSubmitted: true as const }
  props = { ...props, detail: { ...props.detail, runs: [{ ...claude, backend }] } }
  await render()
  expect(receipt()).toBe('已提交到 Claude 会话')
  expect(host.querySelector('.message-receipt.is-received')).not.toBeNull()
  props = { ...props, detail: { ...props.detail, runs: [{ ...claude, backend: { ...backend, inputAccepted: true } }] } }
  await render()
  expect(receipt()).toBe('员工已接收这条消息')
})

test('renders Claude public text in the final message bubble from the first delta, including before a message exists', async () => {
  setClaudeView(claude)
  fixture.evidence = [{ ...textEvent('内部思考', 1), eventType: 'agent.reasoning.block' }]
  await render()
  const bubble = host.querySelector('.message-bubble')!
  expect(bubble.textContent).not.toContain('内部思考')
  expect(bubble.querySelector('[aria-label="停止本次执行"]')).not.toBeNull()
  fixture.evidence = [...fixture.evidence, { ...textEvent('你', 1), id: 'word' }]
  await render()
  expect(bubble.textContent).toBe('你')
  expect(bubble.querySelector('[aria-label="停止本次执行"]')).not.toBeNull()
  fixture.evidence = [{ ...textEvent('你好！', 2), id: 'word' }]
  await render()
  expect(bubble.textContent).toBe('你好！')
  setClaudeView({ ...claude, status: 'completed' }, '你好！')
  await render()
  expect(host.querySelector('.message-bubble')).toBe(bubble)
  expect(bubble.textContent).toBe('你好！')
  expect(host.querySelectorAll('[data-reading-message-id="answer"]')).toHaveLength(1)
})

test('keeps Claude public text and tools in provider order after completion and when opening history', async () => {
  const current = { ...claude, workId: 'native-tool-work', hasPublicExecutionSteps: true }
  setClaudeView(current)
  const note = textEvent('我先看一下文件。', 1)
  const tool = { ...textEvent('', 1), ...nativeActivity('tool', { type: 'commandExecution', name: 'Bash', command: 'cat readme.md', status: 'inProgress' }, false), sequence: 2 } as ExecutionEvidence
  fixture.evidence = [note, tool]
  await render()
  const bubble = host.querySelector('.message-bubble')!
  const order = () => Array.from(bubble.querySelectorAll('[data-execution-item-key]')).map(el => el.textContent)
  expect(order()[0]).toBe('我先看一下文件。')
  expect(order()[1]).toContain('cat readme.md')
  props = { ...props, detail: { ...props.detail, runs: [{ ...current, status: 'waiting_approval' }] } }
  await render()
  expect(bubble.textContent).toContain('等待批准')
  setClaudeView(current)
  fixture.evidence = [note, { ...tool, ...nativeActivity('tool', { type: 'commandExecution', name: 'Bash', command: 'cat readme.md', status: 'completed' }, true) }, { ...textEvent('文件已读取。', 1), id: 'final', sequence: 3 }]
  await render()
  expect(order()[2]).toBe('文件已读取。')
  setClaudeView({ ...current, status: 'completed' }, '文件已读取。')
  await render()
  expect(host.querySelector('.message-bubble')).toBe(bubble)
  for (const phase of ['warm', 'reopen']) {
    if (phase === 'reopen') {
      await act(async () => root.render(null))
      // Existing conversations can predate the hint for skipping single-block history.
      setClaudeView({ ...current, status: 'completed', hasPublicExecutionSteps: undefined }, '文件已读取。')
      await render()
    }
    const shown = host.querySelector('.message-bubble')!
    expect(shown.textContent?.match(/文件已读取。/g)).toHaveLength(1)
    expect(shown.textContent).toMatch(/我先看一下文件。.*cat readme.md.*文件已读取。/s)
    expect(shown.querySelector('[aria-expanded="false"]')).not.toBeNull()
  }
})

test('renders an explicit Claude send_message once when the last public block repeats it', async () => {
  const current = { ...claude, hasPublicExecutionSteps: true }
  setClaudeView(current, '已经发送', 'native-message-id')
  fixture.evidence = [{ ...textEvent('已经发送', 1), id: 'final' }]
  await render()
  expect(host.textContent?.match(/已经发送/g)).toHaveLength(1)
  setClaudeView({ ...current, messageId: 'native-message-id', status: 'completed' }, '已经发送')
  await render()
  expect(host.textContent?.match(/已经发送/g)).toHaveLength(1)
})

test('renders each Claude tool status independently while the model continues and after failure', async () => {
  const current = { ...claude, hasPublicExecutionSteps: true }
  setClaudeView(current)
  const activity = (id: string, status: 'completed' | 'inProgress' | 'failed'): ExecutionEvidence => ({
    ...textEvent('', 1), ...nativeActivity(id, { type: 'commandExecution', name: 'Bash', command: id, status }, status !== 'inProgress'),
  }) as ExecutionEvidence
  fixture.evidence = [textEvent('检查三个文件', 1), activity('first', 'completed'), activity('second', 'inProgress'), activity('third', 'failed')]
  await render()
  const status = (label: string) => host.querySelectorAll(`[role="img"][aria-label="${label}"]`).length
  expect([status('已完成'), status('执行中'), status('失败')]).toEqual([1, 1, 1])
  props = { ...props, detail: { ...props.detail, runs: [{ ...current, status: 'failed', error: '连接已中断' }] } }
  await render()
  expect(host.textContent).toContain('处理失败')
  expect(host.textContent).toContain('检查三个文件')
  expect([status('已完成'), status('已停止'), status('失败')]).toEqual([1, 1, 1])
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
