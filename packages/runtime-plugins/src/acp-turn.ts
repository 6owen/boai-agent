/*
 * [INPUT]: Public Mastra ACP session events and the active employee turn.
 * [OUTPUT]: Await each BOAI receipt before continuing, ignoring Pi startup information.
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
  await services.emit({ type: 'action.resumed', actionId: toolCall.toolCallId })
  return { outcome: { outcome: 'selected' as const, optionId: selected.optionId } }
}

export async function streamAcpTurn(agent: AcpAgent, services: RuntimeServices, requestId: string, text: string,
  accept: () => Promise<void>, nativeToolName?: (meta: Record<string, unknown> | null | undefined) => string | undefined, pi = false) {
  // pi-acp emits a local inventory as an assistant chunk before the turn starts.
  // Only the running turn may acknowledge input or publish text.
  let started = !pi
  let blockKind = '', block = 0, answer = ''
  const finishReasoning = async () => {
    if (blockKind === 'agent_thought_chunk') await services.emit({ type: 'reasoning.delta', id: requestId + ':' + block, delta: '' })
  }
  const tools = new Map<string, { name: string; input?: unknown }>()
  for await (const event of agent.connection.promptStream(text)) {
    services.signal.throwIfAborted()
    const update = event.type === 'session-update' ? event.update : undefined
    if (!started) {
      if (update?.sessionUpdate === 'session_info_update' && (update._meta?.piAcp as { running?: boolean })?.running) started = true
      continue
    }
    const kind = event.type === 'text' ? 'text' : update?.sessionUpdate
    if (kind !== 'text' && kind !== 'agent_thought_chunk' && kind !== 'tool_call' && kind !== 'tool_call_update') continue
    await accept()
    if (kind !== blockKind) {
      await finishReasoning()
      block++
      blockKind = kind
      if (kind === 'text') answer = ''
      if (kind === 'agent_thought_chunk') await services.emit({ type: 'reasoning.started' })
    }
    const id = requestId + ':' + block
    if (event.type === 'text') {
      answer += event.text
      await services.emit({ type: 'message.delta', id, delta: event.text })
    } else if (update?.sessionUpdate === 'agent_thought_chunk' && update.content.type === 'text') {
      await services.emit({ type: 'reasoning.delta', id, delta: update.content.text })
    } else if (update?.sessionUpdate === 'tool_call' || update?.sessionUpdate === 'tool_call_update') {
      const previous = tools.get(update.toolCallId)
      const tool = { name: nativeToolName?.(update._meta) ?? previous?.name ?? update.title ?? update.kind ?? 'Tool', input: update.rawInput ?? previous?.input }
      tools.set(update.toolCallId, tool)
      const done = update.status === 'completed' || update.status === 'failed'
      await services.emit({ type: done ? 'tool.completed' : previous ? 'tool.updated' : 'tool.started',
        id: update.toolCallId, ...tool, ...(done ? { output: update.rawOutput ?? update.content, failed: update.status === 'failed' } : {}) })
      if (tool.name === 'mcp__boai__send_message' && update.status === 'completed') answer = ''
    }
  }
  services.signal.throwIfAborted()
  if (pi && !blockKind) throw new Error('Pi 未返回本轮输出，投递结果未知')
  await accept()
  await finishReasoning()
  return { text: answer }
}
