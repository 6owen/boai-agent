/*
 * [INPUT]: CI 截图使用的隔离单聊与已有消息。
 * [OUTPUT]: 一轮已完成的 Claude 天气查询、两段公开正文及七个可回看的工具步骤。
 * [POS]: 仅用于折叠步骤的 PR 截图。
 * [PROTOCOL]: 变化同步 Header 和所属 .folder.md。
 */
import type { AgentRun, Message } from '../../../packages/shared/src/domain'
import type { ProductStore } from '../../../packages/runtime/src/adapters/storage/product-store'
import { nativeActivity } from '../../../packages/runtime/src/adapters/native-events'
import { ExecutionRepository } from '../../../packages/runtime/src/modules/conversations/execution'

export async function seedClaudeChatPreview(store: ProductStore, conversationId: string) {
  const history = await store.load<Message>('messages', { conversationId })
  const lastSequence = Math.max(0, ...history.map(message => message.sequence))
  const finishedAt = new Date().toISOString()
  const createdAt = new Date(Date.parse(finishedAt) - 32_000).toISOString()
  const note = '搜索摘要里的预报时间不一致，我打开中国天气网的南京页面核对。'
  const answer = '南京今天多云，气温 12～20°C，风力小于 3 级。下午两点左右最暖，出门带件薄外套就好。'
  const run: AgentRun = {
    id: 'preview-claude-weather', conversationId, agentId: 'researcher', agentName: '研究员',
    triggerMessageId: 'preview-weather-question', messageId: 'preview-weather-answer',
    phase: 'execution', responseKind: 'chat', status: 'completed', createdAt, finishedAt,
    toolEvents: [], hasPublicExecutionSteps: true,
    backend: { kind: 'claude-local', profileId: 'preview-claude', profileRevision: 1, externalInvocations: 1, sessionPolicy: 'scoped', toolControl: 'host-bridge', inputAccepted: true },
  }
  const question: Message = { id: 'preview-weather-question', conversationId, senderType: 'user', senderId: 'user', senderName: '我',
    content: '看看今天南京的天气怎么样？', sequence: lastSequence + 1, status: 'completed', createdAt }
  const reply: Message = { id: run.messageId, conversationId, senderType: 'agent', senderId: run.agentId, senderName: run.agentName,
    runId: run.id, content: answer, sequence: lastSequence + 2, status: 'completed', createdAt: finishedAt }
  await store.write([{ collection: 'runs', id: run.id, value: run }, ...[question, reply].map(value => ({ collection: 'messages', id: value.id, value }))])
  const evidence = new ExecutionRepository(store, () => {})
  const steps = ['Skill', 'ToolSearch', 'WebSearch', 'WebFetch', 'ToolSearch', 'WebFetch', 'Read']
  for (const [index, name] of steps.entries()) {
    if (index === 4) await evidence.append(run, { id: 'note', eventType: 'agent.text.block', payload: { text: note } })
    await evidence.append(run, nativeActivity(`weather-tool-${index}`, { type: 'tool_use', name, status: index === 3 ? 'failed' : 'completed' }, true))
  }
  await evidence.append(run, { id: 'answer', eventType: 'agent.text.block', payload: { text: answer } })
}
