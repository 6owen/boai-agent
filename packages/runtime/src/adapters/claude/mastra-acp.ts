/*
 * [INPUT]: Verified local Claude binary, topic, permission policy, employee instructions and scoped tools.
 * [OUTPUT]: Mastra ACP session, native turn receipts and ordered BOAI chat events.
 * [POS]: Local-login Claude preview. Existing Paseo references stay with their owner.
 */
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import type { AcpAgent } from '@mastra/acp'
import { toolServer } from '@boai/runtime-plugins/tool-server'
import type { RuntimeServices, RuntimeSessionInput, RuntimeSubmission } from '@boai/runtime-plugin-sdk'

const prefix = 'boai-mastra-acp:1:'
const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i
export function isMastraClaudeReference(ref?: string) { return ref?.startsWith(prefix) === true }

type Options = { env?: NodeJS.ProcessEnv; modeId?: string; modelId?: string; thinkingOptionId?: string }
type Prompt = Exclude<Parameters<AcpAgent['connection']['promptStream']>[0], string>
type ClaudeSdkNotice = {
  type?: string
  subtype?: string
  model?: string
  parent_tool_use_id?: string
  event?: { type: string; content_block?: { type: string } }
}
const scopeKeys = ['BOAI_CLI_EMPLOYEE_RUN', 'BOAI_SERVER_URL', 'BOAI_SERVER_TOKEN', 'BOAI_CLI_NODE', 'BOAI_CLI_TOOL_CLIENT']

export function createMastraClaudeDriver(services: RuntimeServices, options: Options) {
  const { launch, signal } = services
  let env = options.env ?? {}
  let agent: AcpAgent | undefined
  let bridge: Awaited<ReturnType<typeof toolServer>> | undefined
  let currentRequest: string | undefined
  let acknowledge: (() => Promise<void>) | undefined
  let reportedModelId: string | undefined
  let shutdown: Promise<void> | undefined
  let cancelTimeout: NodeJS.Timeout | undefined
  let refreshScope = false
  let closed = false

  function disconnect() { shutdown ??= agent?.connection.disconnectAndWait() }
  function abort() {
    if (currentRequest) {
      // promptStream sends session/cancel. Allow its reply before forcing a stuck child to exit.
      cancelTimeout = setTimeout(disconnect, 1000).unref()
    } else disconnect()
  }
  async function closeSession() {
    closed = true
    signal.removeEventListener('abort', abort)
    clearTimeout(cancelTimeout)
    disconnect()
    await Promise.all([shutdown, bridge?.close()])
    bridge = undefined
  }

  async function openSession(input: RuntimeSessionInput & { ephemeral?: boolean }) {
    signal.throwIfAborted()
    const resume = input.resumeRef?.slice(prefix.length)
    if (input.resumeRef && (!isMastraClaudeReference(input.resumeRef) || !uuid.test(resume ?? ''))) throw new Error('Claude ACP 会话引用无效')
    if (input.tools.length) bridge = await toolServer(services, input.tools, true)
    try {
      signal.throwIfAborted()
      const entry = createRequire(import.meta.url).resolve('@agentclientprotocol/claude-agent-acp/package.json')
      const sessionConfig = options.modeId ? { configOptions: [{ configId: 'mode', value: options.modeId }] } : {}
      const { AcpAgent } = await import('@mastra/acp')
      signal.throwIfAborted()
      agent = new AcpAgent({
        id: 'boai-claude', description: 'BOAI Claude employee',
        command: process.execPath, args: [join(dirname(entry), 'dist/index.js')], cwd: launch.cwd,
        inheritEnv: false,
        env: {
          ...Object.fromEntries(Object.entries(env).filter((item): item is [string, string] => typeof item[1] === 'string')),
          CLAUDE_CODE_EXECUTABLE: launch.executable, CLAUDE_AGENT_ACP_PROTOCOL: 'v1', ELECTRON_RUN_AS_NODE: '1',
        },
        initialize: { clientCapabilities: {} },
        session: {
          ...sessionConfig,
          mcpServers: bridge ? [{ type: 'http', name: 'boai', url: bridge.url, headers: [] }] : [],
          _meta: {
            systemPrompt: { append: input.instructions },
            claudeCode: {
              emitRawSDKMessages: [{ type: 'stream_event' }, { type: 'system', subtype: 'init' }],
              options: {
                ...(resume ? { resume } : {}), ...(options.modelId ? { model: options.modelId } : {}),
                ...(options.thinkingOptionId ? { effort: options.thinkingOptionId } : {}),
              },
            },
          },
        },
        createClient: client => ({
          sessionUpdate: notification => client.sessionUpdate(notification),
          requestPermission: request => client.requestPermission(request),
          async extNotification(method, params) {
            if (!currentRequest || signal.aborted || params.sessionId !== agent?.connection.sessionId) return
            if (method === '_boai/input_submitted' && params.requestId === currentRequest) await acknowledge?.()
            if (method !== '_claude/sdkMessage') return
            const message = params.message as ClaudeSdkNotice | undefined
            if (message?.parent_tool_use_id) return
            if (message?.type === 'system' && message.subtype === 'init') reportedModelId = message.model
            if (message?.event?.type === 'content_block_start' && message.event.content_block?.type === 'thinking') {
              services.emit({ type: 'reasoning.started' })
            }
          },
        }),
        onPermissionRequest: async request => {
          if (!currentRequest || signal.aborted || request.sessionId !== agent?.connection.sessionId) return { outcome: { outcome: 'cancelled' } }
          const id = request.toolCall.toolCallId
          const result = await services.action({ id, kind: 'approval', title: request.toolCall.title ?? 'Claude 请求权限',
            detail: request.toolCall.rawInput ?? {}, options: request.options.map(option => ({ id: option.optionId, label: option.name })) })
          const option = request.options.find(option => option.optionId === result.option)
          if (signal.aborted || !option) return { outcome: { outcome: 'cancelled' } }
          services.emit({ type: 'action.resumed', actionId: id })
          return { outcome: { outcome: 'selected', optionId: option.optionId } }
        },
      })
      signal.addEventListener('abort', abort, { once: true })
      await agent.getAvailableModels()
      signal.throwIfAborted()
      const sessionId = agent.connection.sessionId
      if (!sessionId || !uuid.test(sessionId) || (resume && sessionId !== resume)) throw new Error('Claude ACP 未确认原会话')
      if (options.modeId && agent.connection.sessionModeId !== options.modeId) throw new Error('Claude ACP 未确认员工权限模式')
      return { sessionId, ...(input.ephemeral ? {} : { resumeRef: prefix + sessionId }) }
    } catch (error) { await closeSession(); throw error }
  }

  async function submit(input: RuntimeSubmission, onSubmitted?: () => Promise<void>): Promise<{ text: string; reportedModelId?: string }> {
    if (!agent || closed || currentRequest) throw new Error('Claude ACP 话题尚未就绪')
    signal.throwIfAborted()
    const prompt: Prompt = { _meta: { boaiRequestId: input.requestId }, prompt: [{ type: 'text', text: input.text }] }
    for (const image of input.images) {
      const match = /^data:(image\/[\w.+-]+);base64,([\s\S]+)$/.exec(image)
      if (!match) throw new Error('Claude ACP 图片格式无效')
      prompt.prompt.push({ type: 'image', mimeType: match[1], data: match[2] })
    }
    if (refreshScope) prompt._meta = { ...prompt._meta, boaiRunEnvironment: Object.fromEntries(scopeKeys.map(key => [key, env[key] ?? ''])) }
    let accepted = false
    let blockKind = '', block = 0, answer = ''
    const finishReasoning = () => {
      if (blockKind === 'agent_thought_chunk') services.emit({ type: 'reasoning.delta', id: input.requestId + ':' + block, delta: '' })
    }
    const tools = new Map<string, { name: string; input?: unknown }>()
    let receipt: Promise<void> | undefined
    acknowledge = () => receipt ??= Promise.resolve().then(onSubmitted)
    currentRequest = input.requestId
    bridge?.beginTurn(input.requestId)
    try {
      for await (const event of agent.connection.promptStream(prompt, signal)) {
        signal.throwIfAborted()
        const update = event.type === 'session-update' ? event.update : undefined
        const kind = event.type === 'text' ? 'text' : update?.sessionUpdate
        if (kind !== 'text' && kind !== 'agent_thought_chunk' && kind !== 'tool_call' && kind !== 'tool_call_update') continue
        if (!accepted) {
          await acknowledge()
          services.emit({ type: 'input.accepted', requestId: input.requestId })
          accepted = true
        }
        if (kind !== blockKind) {
          finishReasoning()
          block++
          blockKind = kind
          if (kind === 'text') answer = ''
        }
        const id = input.requestId + ':' + block
        if (event.type === 'text') {
          answer += event.text
          services.emit({ type: 'message.delta', id, delta: event.text })
        } else if (update?.sessionUpdate === 'agent_thought_chunk' && update.content.type === 'text') {
          services.emit({ type: 'reasoning.delta', id, delta: update.content.text })
        } else if (update?.sessionUpdate === 'tool_call' || update?.sessionUpdate === 'tool_call_update') {
          const previous = tools.get(update.toolCallId)
          const meta = update._meta?.claudeCode as { toolName?: string } | undefined
          const tool = { name: meta?.toolName ?? previous?.name ?? update.title ?? update.kind ?? 'Tool', input: update.rawInput ?? previous?.input }
          tools.set(update.toolCallId, tool)
          const done = update.status === 'completed' || update.status === 'failed'
          services.emit({ type: done ? 'tool.completed' : previous ? 'tool.updated' : 'tool.started',
            id: update.toolCallId, ...tool, ...(done ? { output: update.rawOutput ?? update.content, failed: update.status === 'failed' } : {}) })
          if (tool.name === 'mcp__boai__send_message' && update.status === 'completed') answer = ''
        }
      }
      signal.throwIfAborted()
      // A successful ACP session/prompt response is also a receipt for a turn with no content.
      if (!accepted) {
        await acknowledge()
        services.emit({ type: 'input.accepted', requestId: input.requestId })
      }
      finishReasoning()
      services.emit({ type: 'session.idle' })
      return { text: answer, reportedModelId }
    } finally {
      currentRequest = undefined
      acknowledge = undefined
      bridge?.endTurn()
    }
  }

  return {
    openSession, submit, closeSession,
    readyToReuse: () => !closed && agent?.connection.isConnected === true && !currentRequest,
    async finishTurn() { await bridge?.drain() },
    async updateCliEnvironment(next: NodeJS.ProcessEnv) { env = next; refreshScope = true },
  }
}
