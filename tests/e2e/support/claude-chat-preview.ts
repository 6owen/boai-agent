/*
 * [INPUT]: CI 截图使用的隔离单聊与已有消息。
 * [OUTPUT]: 完成或停止的天气查询用于轨迹和错误浮层，未发出答复的中断任务用于员工执行卡。
 * [POS]: PR 截图的 Claude 私聊步骤摘要和执行轨迹弹窗。
 * [PROTOCOL]: 变化同步 Header 和所属 .folder.md。
 */
import type { AgentRun, Message } from '../../../packages/shared/src/domain'
import type { ProductStore } from '../../../packages/runtime/src/adapters/storage/product-store'
import { nativeActivity } from '../../../packages/runtime/src/adapters/native-events'
import { ExecutionRepository } from '../../../packages/runtime/src/modules/conversations/execution'

export async function seedClaudeChatPreview(store: ProductStore, conversationId: string, status: 'completed' | 'cancelled' | 'interrupted' = 'completed') {
  const history = await store.load<Message>('messages', { conversationId })
  const lastSequence = Math.max(0, ...history.map(message => message.sequence))
  const finishedAt = new Date().toISOString()
  const createdAt = new Date(Date.parse(finishedAt) - 32_000).toISOString()
  const note = '搜索摘要里的预报时间不一致，我打开中国天气网的南京页面核对。'
  const answer = '南京今天多云，气温 12～20°C，风力小于 3 级。下午两点左右最暖，出门带件薄外套就好。'
  const run: AgentRun = {
    id: 'preview-claude-weather', conversationId, agentId: 'researcher', agentName: '研究员',
    triggerMessageId: 'preview-weather-question', messageId: 'preview-weather-answer',
    phase: 'execution', responseKind: status === 'interrupted' ? 'task' : 'chat', status, createdAt, finishedAt,
    ...(status === 'cancelled' && { error: '用户停止本次原生执行' }),
    ...(status === 'interrupted' && { error: '应用退出时任务尚未完成，可重新执行' }),
    toolEvents: [], hasPublicExecutionSteps: true,
    backend: { kind: 'claude-local', profileId: 'preview-claude', profileRevision: 1, externalInvocations: 1, sessionPolicy: 'scoped', toolControl: 'host-bridge', inputAccepted: true },
  }
  const question: Message = { id: 'preview-weather-question', conversationId, senderType: 'user', senderId: 'user', senderName: '我',
    content: '看看今天南京的天气怎么样？', sequence: lastSequence + 1, status: 'completed', createdAt }
  const reply: Message = { id: run.messageId, conversationId, senderType: 'agent', senderId: run.agentId, senderName: run.agentName,
    runId: run.id, content: answer, sequence: lastSequence + 2, status: 'completed', createdAt: finishedAt }
  const messages = status === 'interrupted' ? [question] : [question, reply]
  await store.write([{ collection: 'runs', id: run.id, value: run }, ...messages.map(value => ({ collection: 'messages', id: value.id, value }))])
  const evidence = new ExecutionRepository(store, () => {})
  const steps = [
    { name: 'Skill', start: 300, end: 900 },
    { name: 'ToolSearch', start: 1_200, end: 2_000 },
    { name: 'WebSearch', start: 2_500, end: 6_800 },
    { name: 'WebFetch', start: 7_100, end: 10_200 },
    { name: 'ToolSearch', start: 12_500, end: 13_300 },
    { name: 'WebFetch', start: 15_000, end: 23_900 },
    { name: 'Read', start: 24_200, end: 28_500 },
  ]
  const timing = new Map<string, { startedAt: string; finishedAt: string }>()
  const at = (offset: number) => new Date(Date.parse(createdAt) + offset).toISOString()
  await evidence.append(run, { id: 'thinking', eventType: 'agent.reasoning.block', payload: { text: '先核对预报的发布时间。' } })
  for (const [index, { name, start, end }] of steps.entries()) {
    if (index === 4) await evidence.append(run, { id: 'note', eventType: 'agent.text.block', payload: { text: note } })
    const operationId = `weather-tool-${index}`
    const failed = index === 3
    timing.set(operationId, { startedAt: at(start), finishedAt: at(end) })
    await evidence.append(run, nativeActivity(operationId, { type: 'tool_use', name,
      ...(name === 'WebSearch' ? { input: { query: '南京 今日天气 中央气象台' } } : {}),
      status: failed ? 'failed' : 'completed',
      result: failed ? '页面读取失败' : '已完成', isError: failed }, true))
  }
  if (status !== 'interrupted') await evidence.append(run, { id: 'answer', eventType: 'agent.text.block', payload: { text: answer } })

  // The screenshot replays a 32-second run without waiting for wall time.
  const records = await store.queryExecutionEvidence(run.id)
  await store.write(records.map(event => {
    const span = event.canonical && timing.get(event.canonical.operationId)
    const timestamp = event.eventType === 'agent.reasoning.block' ? createdAt : (event.payload as { text?: string }).text === note ? at(11_000) : finishedAt
    const value = span ? { ...event, createdAt: span.startedAt, updatedAt: span.finishedAt, observedTiming: span }
      : { ...event, createdAt: timestamp, updatedAt: timestamp }
    return { collection: 'executionEvidence', id: event.id, value }
  }))
}
