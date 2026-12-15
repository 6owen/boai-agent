/*
 * [OUTPUT]: 按 Claude 消息 ID 分开说明与最终回复，保留 Codex 流式命令输出。
 * [INPUT]: Public Mastra ACP session events and the active employee turn.
 * [OUTPUT]: Preserve Codex commentary and the active turn's reported context limit.
 * [PROTOCOL]: Update Header and .folder.md on change.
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
  accept: () => Promise<void>, nativeToolName?: (meta: Record<string, unknown> | null | undefined) => string | undefined, pi = false, messageIds?: (string | null | undefined)[]) {
  // pi-acp emits a local inventory as an assistant chunk before the turn starts.
  // Only the running turn may acknowledge input or publish text.
  let contextWindowTokens: number | undefined
  let started = !pi
  let blockKind = '', block = 0, answer = ''
  const finishReasoning = async () => {
    if (blockKind === 'agent_thought_chunk') await services.emit({ type: 'reasoning.delta', id: requestId + ':' + block, delta: '' })
  }
  const tools = new Map<string, { name: string; input?: unknown; parentId?: string }>()
  const outputs = new Map<string, string>()
  let messageId: string | null | undefined
  const spawned = new Map<string, string>()
  for await (const event of agent.connection.promptStream(text)) {
    services.signal.throwIfAborted()
    const update = event.type === 'session-update' ? event.update : undefined
    if (!started) {
      if (update?.sessionUpdate === 'session_info_update' && (update._meta?.piAcp as { running?: boolean })?.running) started = true
      continue
    }
    if (update?.sessionUpdate === 'usage_update' && Number.isSafeInteger(update.size) && update.size > 0) {
      contextWindowTokens = update.size
    }
    const commentary = update?.sessionUpdate === 'agent_thought_chunk' && (update._meta?.codex as { phase?: string } | undefined)?.phase === 'commentary'
    const kind = event.type === 'text' ? 'text' : commentary ? 'commentary' : update?.sessionUpdate
    if (kind !== 'commentary' && kind !== 'text' && kind !== 'agent_thought_chunk' && kind !== 'tool_call' && kind !== 'tool_call_update') continue
    await accept()
    const nextId = event.type === 'text' ? messageIds?.shift() : undefined
    if (kind !== blockKind || nextId && messageId && nextId !== messageId) {
      await finishReasoning()
      block++
      blockKind = kind
      if (kind === 'text') answer = ''
      if (kind === 'agent_thought_chunk') await services.emit({ type: 'reasoning.started' })
    }
    const id = requestId + ':' + block
    if (event.type === 'text') {
      messageId = nextId
      answer += event.text
      await services.emit({ type: 'message.delta', id, delta: event.text })
    } else if (update?.sessionUpdate === 'agent_thought_chunk' && update.content.type === 'text') {
      await services.emit({ type: commentary ? 'message.delta' : 'reasoning.delta', id, delta: update.content.text })
    } else if (update?.sessionUpdate === 'tool_call' || update?.sessionUpdate === 'tool_call_update') {
      const previous = tools.get(update.toolCallId)
      // Only link activity to an actual call seen on this turn. A Codex
      // subagent activity identifies its thread, Claude names its parent tool.
      const codex = update._meta?.codex as { collaboration?: { tool?: string; receiverThreadIds?: unknown }; subagent?: { threadId?: string } } | undefined
      const launched = codex?.collaboration
      if (launched?.tool === 'spawnAgent' && Array.isArray(launched.receiverThreadIds)) {
        for (const thread of launched.receiverThreadIds) if (typeof thread === 'string') spawned.set(thread, update.toolCallId)
      }
      const parent = codex?.subagent?.threadId ? spawned.get(codex.subagent.threadId)
        : (update._meta?.claudeCode as { parentToolUseId?: unknown } | undefined)?.parentToolUseId
      const parentId = previous?.parentId ?? (typeof parent === 'string' && parent !== update.toolCallId && tools.has(parent) ? parent : undefined)
      const tool = { ...(parentId ? { parentId } : {}), name: nativeToolName?.(update._meta) ?? previous?.name ?? update.title ?? update.kind ?? 'Tool', input: update.rawInput ?? previous?.input }
      tools.set(update.toolCallId, tool)
      const done = update.status === 'completed' || update.status === 'failed'
      const terminal = (update._meta?.terminal_output_delta ?? update._meta?.terminal_output) as { data?: unknown } | undefined
      if (typeof terminal?.data === 'string') outputs.set(update.toolCallId, (outputs.get(update.toolCallId) ?? '') + terminal.data)
      const output = update.rawOutput ?? update.content
      const streamed = outputs.get(update.toolCallId)
      if (done) outputs.delete(update.toolCallId)
      const result = streamed && output && typeof output === 'object' && 'formatted_output' in output && !output.formatted_output
        ? { ...output, formatted_output: streamed } : output ?? streamed
      await services.emit({ type: done ? 'tool.completed' : previous ? 'tool.updated' : 'tool.started',
        id: update.toolCallId, ...tool, ...(done ? { output: result, failed: update.status === 'failed' } : {}) })
      if (tool.name === 'mcp__boai__send_message' && update.status === 'completed') answer = ''
    }
  }
  services.signal.throwIfAborted()
  if (pi && !blockKind) throw new Error('Pi 未返回本轮输出，投递结果未知')
  await accept()
  await finishReasoning()
  return { text: answer, ...(contextWindowTokens ? { contextWindowTokens } : {}) }
}
