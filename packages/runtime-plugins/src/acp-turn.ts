/*
 * [INPUT]: Public Mastra ACP session events and the active employee turn.
 * [OUTPUT]: Ordered BOAI text, reasoning, tool activity and permission choices.
 * [POS]: Shared presentation boundary for ACP employees.
 */
import type { AcpAgent, CreateACPToolOptions } from '@mastra/acp'
import type { RuntimeServices } from '@boai/runtime-plugin-sdk'

type PermissionRequest = Parameters<NonNullable<CreateACPToolOptions['onPermissionRequest']>>[0]
export async function requestAcpPermission(services: RuntimeServices, request: PermissionRequest) {
  const { toolCall, options } = request
  const cancelled = { outcome: { outcome: 'cancelled' as const } }
  if (services.signal.aborted || services.launch.executionPermission === 'read-only') return cancelled
  if (services.launch.executionPermission === 'full-access') {
    const allow = options.find(option => option.kind === 'allow_once')
    if (allow) return { outcome: { outcome: 'selected' as const, optionId: allow.optionId } }
  }
  const result = await services.action({
    id: toolCall.toolCallId, kind: 'approval', title: toolCall.title ?? '员工请求权限',
    detail: toolCall.rawInput ?? {}, options: options.map(option => ({ id: option.optionId, label: option.name })),
  })
  const selected = options.find(option => option.optionId === result.option)
  if (services.signal.aborted || !selected) return cancelled
  services.emit({ type: 'action.resumed', actionId: toolCall.toolCallId })
  return { outcome: { outcome: 'selected' as const, optionId: selected.optionId } }
}

export async function streamAcpTurn(agent: AcpAgent, services: RuntimeServices, requestId: string, text: string,
  accept: () => Promise<void>, nativeToolName?: (meta: Record<string, unknown> | null | undefined) => string | undefined) {
  let blockKind = '', block = 0, answer = ''
  const finishReasoning = () => {
    if (blockKind === 'agent_thought_chunk') services.emit({ type: 'reasoning.delta', id: requestId + ':' + block, delta: '' })
  }
  const tools = new Map<string, { name: string; input?: unknown }>()
  for await (const event of agent.connection.promptStream(text)) {
    services.signal.throwIfAborted()
    const update = event.type === 'session-update' ? event.update : undefined
    const kind = event.type === 'text' ? 'text' : update?.sessionUpdate
    if (kind !== 'text' && kind !== 'agent_thought_chunk' && kind !== 'tool_call' && kind !== 'tool_call_update') continue
    await accept()
    if (kind !== blockKind) {
      finishReasoning()
      block++
      blockKind = kind
      if (kind === 'text') answer = ''
      if (kind === 'agent_thought_chunk') services.emit({ type: 'reasoning.started' })
    }
    const id = requestId + ':' + block
    if (event.type === 'text') {
      answer += event.text
      services.emit({ type: 'message.delta', id, delta: event.text })
    } else if (update?.sessionUpdate === 'agent_thought_chunk' && update.content.type === 'text') {
      services.emit({ type: 'reasoning.delta', id, delta: update.content.text })
    } else if (update?.sessionUpdate === 'tool_call' || update?.sessionUpdate === 'tool_call_update') {
      const previous = tools.get(update.toolCallId)
      const tool = { name: nativeToolName?.(update._meta) ?? previous?.name ?? update.title ?? update.kind ?? 'Tool', input: update.rawInput ?? previous?.input }
      tools.set(update.toolCallId, tool)
      const done = update.status === 'completed' || update.status === 'failed'
      services.emit({ type: done ? 'tool.completed' : previous ? 'tool.updated' : 'tool.started',
        id: update.toolCallId, ...tool, ...(done ? { output: update.rawOutput ?? update.content, failed: update.status === 'failed' } : {}) })
      if (tool.name === 'mcp__boai__send_message' && update.status === 'completed') answer = ''
    }
  }
  services.signal.throwIfAborted()
  await accept()
  finishReasoning()
  services.emit({ type: 'session.idle' })
  return { text: answer }
}
