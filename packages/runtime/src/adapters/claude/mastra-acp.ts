/*
 * [INPUT]: Verified Claude executable, native session configuration and employee MCP tools.
 * [OUTPUT]: A reusable upstream Mastra ACP connection bound to the employee topic.
 * [POS]: Claude launch and resume settings; standard turn events use the shared ACP projection.
 */
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import type { AcpAgent } from '@mastra/acp'
import { toolServer } from '@boai/runtime-plugins/tool-server'
import type { RuntimeServices, RuntimeSessionInput, RuntimeSubmission } from '@boai/runtime-plugin-sdk'
import { requestAcpPermission, streamAcpTurn } from '../mastra/acp-turn'

const prefix = 'boai-mastra-acp:1:'
const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i
export function isMastraClaudeReference(ref?: string) { return ref?.startsWith(prefix) === true }

type Options = { env?: NodeJS.ProcessEnv; modeId?: string; modelId?: string; thinkingOptionId?: string }

export function createMastraClaudeDriver(services: RuntimeServices, options: Options) {
  const { launch, signal } = services
  let agent: AcpAgent | undefined
  let bridge: Awaited<ReturnType<typeof toolServer>> | undefined
  let acceptTurn: (() => Promise<void>) | undefined
  let cancelTimeout: NodeJS.Timeout | undefined
  let closed = false

  function disconnect() { agent?.connection.disconnect() }
  function abort() {
    if (!acceptTurn) return disconnect()
    void agent?.connection.cancel().catch(disconnect)
    cancelTimeout = setTimeout(disconnect, 1000).unref()
  }
  async function closeSession() {
    closed = true
    signal.removeEventListener('abort', abort)
    clearTimeout(cancelTimeout)
    disconnect()
    await bridge?.close()
  }

  async function openSession(input: RuntimeSessionInput & { ephemeral?: boolean }) {
    signal.throwIfAborted()
    const resume = input.resumeRef?.slice(prefix.length)
    if (input.resumeRef && (!isMastraClaudeReference(input.resumeRef) || !uuid.test(resume ?? ''))) throw new Error('Claude ACP 会话引用无效')
    try {
      if (input.tools.length) bridge = await toolServer(services, input.tools, true)
      const entry = createRequire(import.meta.url).resolve('@agentclientprotocol/claude-agent-acp/package.json')
      const { AcpAgent } = await import('@mastra/acp')
      signal.throwIfAborted()
      // Mastra overlays its env on process.env. Mask everything the employee launch policy removed.
      const env = Object.fromEntries(Object.keys({ ...process.env, ...options.env }).map(key => [key, options.env?.[key] ?? '']))
      const sessionConfig = options.modeId ? { configOptions: [{ configId: 'mode', value: options.modeId }] } : {}
      agent = new AcpAgent({
        id: 'boai-claude', description: 'BOAI Claude employee',
        command: process.execPath, args: [join(dirname(entry), 'dist/index.js')], cwd: launch.cwd,
        env: { ...env, CLAUDE_CODE_EXECUTABLE: launch.executable, CLAUDE_AGENT_ACP_PROTOCOL: 'v1', ELECTRON_RUN_AS_NODE: '1' },
        initialize: { clientCapabilities: {} },
        session: {
          ...sessionConfig,
          mcpServers: bridge ? [{ type: 'http', name: 'boai', url: bridge.url, headers: [] }] : [],
          _meta: {
            systemPrompt: { append: input.instructions },
            claudeCode: { options: {
              ...(resume ? { resume } : {}), ...(options.modelId ? { model: options.modelId } : {}),
              ...(options.thinkingOptionId ? { effort: options.thinkingOptionId } : {}),
              ...(options.modeId && options.modeId !== 'bypassPermissions' ? { allowDangerouslySkipPermissions: false } : {}),
            } },
          },
        },
        // This native agent handles files itself. Expose only the two advertised client methods.
        createClient: client => ({
          sessionUpdate: update => client.sessionUpdate(update),
          requestPermission: request => client.requestPermission(request),
          async extNotification() { /* Only standard session updates feed the employee UI. */ },
        }),
        async onPermissionRequest(request) {
          if (!acceptTurn || signal.aborted || request.sessionId !== agent?.connection.sessionId) return { outcome: { outcome: 'cancelled' } }
          await acceptTurn()
          return requestAcpPermission(services, request)
        },
      })
      signal.addEventListener('abort', abort, { once: true })
      await agent.getAvailableModels()
      signal.throwIfAborted()
      const sessionId = agent.connection.sessionId
      if (!sessionId || !uuid.test(sessionId) || (resume && sessionId !== resume)) throw new Error('Claude ACP 未确认原会话')
      return { sessionId, ...(input.ephemeral ? {} : { resumeRef: prefix + sessionId }) }
    } catch (error) { await closeSession(); throw error }
  }

  async function submit(input: RuntimeSubmission, onSubmitted?: () => Promise<void>): Promise<{ text: string; reportedModelId?: string }> {
    if (!agent || closed || acceptTurn) throw new Error('Claude ACP 话题尚未就绪')
    signal.throwIfAborted()
    let receipt: Promise<void> | undefined
    acceptTurn = () => receipt ??= Promise.resolve().then(onSubmitted).then(() => services.emit({ type: 'input.accepted', requestId: input.requestId }))
    bridge?.beginTurn(input.requestId)
    try {
      // Native material messages already include the authorized original path for each attachment.
      return await streamAcpTurn(agent, services, input.requestId, input.text, acceptTurn, meta => {
        const name = (meta?.claudeCode as { toolName?: unknown } | undefined)?.toolName
        return typeof name === 'string' ? name : undefined
      })
    } finally {
      acceptTurn = undefined
      bridge?.endTurn()
    }
  }

  return { openSession, submit, closeSession, readyToReuse: () => !closed && !!agent?.connection.sessionId && !acceptTurn, finishTurn: () => bridge?.drain() }
}
