/*
 * [OUTPUT]: 在 Mastra 原连接处理表单、核对同进程技能、限定 Codex 原轮次补充。
 * [INPUT]: Selected program, ACP options and current employee tool authority.
 * [OUTPUT]: Observe the direct child closing so an idle topic can release its MCP server immediately.
 * [OUTPUT]: A connected Mastra AcpAgent, per-turn callbacks and cleanup.
 * [POS]: The only native chat transport. No BOAI module loader or request protocol.
 * [PROTOCOL]: Keep Header and .folder.md in sync with the pinned public ACP API.
 */
import { channel } from 'node:diagnostics_channel'
import type { ChildProcess } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import type { AcpAgent, CreateACPToolOptions } from '@mastra/acp'
import type { RuntimeServices, RuntimeSessionInput, RuntimeSubmission } from '@boai/runtime-plugin-sdk'
import { requestAcpPermission, streamAcpTurn } from './acp-turn'
import { requestAcpInput } from './acp-input'
import { toolServer } from './tool-server'

const host = createRequire(import.meta.url)
export function adapterEntry(name: string) {
  const manifest = host.resolve(name + '/package.json')
  return join(dirname(manifest), 'dist/index.js')
}
// Mastra merges these overrides over process.env. Node omits undefined entries at spawn.
export function acpChildEnvironment(env: NodeJS.ProcessEnv): Record<string, string> {
  const overrides: NodeJS.ProcessEnv = { ...env }
  for (const name of Object.keys(process.env)) {
    if (!(name in overrides)) overrides[name] = undefined
  }
  return overrides as Record<string, string>
}
type LaunchOptions = Pick<CreateACPToolOptions, 'command' | 'args' | 'session' | 'model'> & {
  env?: NodeJS.ProcessEnv; prefixInstructions?: boolean; reference?: string; expectedSession?: string
}
export type AcpOptions = {
  guard?: string
  pi?: boolean
  codex?: boolean
  codexSkillIdentity?: (data: Record<string, unknown>, signal: AbortSignal) => Promise<string>
  requireClaudeToolId?: boolean
  nativeToolName?: Parameters<typeof streamAcpTurn>[5]
  configure(input: RuntimeSessionInput, toolUrl: string | undefined,
    executable: (extra?: string[]) => Promise<string>): Promise<LaunchOptions> | LaunchOptions
}
export type EmployeeAcp = Awaited<ReturnType<typeof openAcpSession>>
export async function openAcpSession(services: RuntimeServices, options: AcpOptions, input: RuntimeSessionInput & { ephemeral?: boolean }, onExit?: () => void) {
  const { launch, signal } = services
  let exited: Promise<void> | undefined
  let agent: AcpAgent | undefined, bridge: Awaited<ReturnType<typeof toolServer>> | undefined
  let initialSkills: string | undefined
  // Mastra 0.4.5 exposes no wrapper for ACP extension methods. Use only its
  // existing SDK connection and the pinned Codex bridge's scoped methods.
  function codexExtension(method: '_session/steering' | '_boai/sessionSkills', params: object) {
    signal.throwIfAborted()
    const sdk = (agent?.connection as unknown as { connection?: { extMethod(name: string, params: object): Promise<Record<string, unknown>> } } | undefined)?.connection
    if (!sdk?.extMethod || !options.codex || !agent?.connection.sessionId) throw new Error('Codex ACP 扩展不可用')
    return sdk.extMethod(method, { sessionId: agent.connection.sessionId, ...params })
  }
  let beginTurn: ((turnId: string, userAgent?: string) => void) | undefined
  let messageIds: (string | null | undefined)[] | undefined
  let preview: ((delta: string) => void) | undefined
  let acceptTurn: (() => Promise<void>) | undefined
  let timer: NodeJS.Timeout | undefined, wrapper: string | undefined
  let prefix = '', closed = false
  let used = 0, compactCommand = false, maintenance = false
  let notifiedSession = ''
  let commandsReceived = false
  let resolveCommands!: () => void
  const commandUpdate = new Promise<void>(resolve => { resolveCommands = resolve })
  function disconnect() { agent?.connection.disconnect() }
  function abort() {
    if (!acceptTurn) return disconnect()
    void agent?.connection.cancel().catch(disconnect)
    timer = setTimeout(disconnect, options.guard ? 100 : 1000).unref()
  }
  async function closeSession() {
    closed = true
    signal.removeEventListener('abort', abort)
    clearTimeout(timer)
    disconnect()
    try { await Promise.all([bridge?.close(), exited]) } finally { if (wrapper) await rm(wrapper, { recursive: true, force: true }) }
  }
  // Upstream bridges accept one executable path. Preserve the verified program's full argv without shell interpolation.
  async function executable(extra: string[] = []) {
    if (!launch.runtime && !launch.args.length && !extra.length) return launch.executable
    if (process.platform === 'win32') throw new Error('此 ACP 桥在 Windows 上需要可直接执行且无附加参数的程序')
    const argv = [...(launch.runtime === 'node' ? [process.execPath] : []), launch.executable, ...launch.args, ...extra]
    const quoted = argv.map(arg => "'" + arg.replaceAll("'", "'\\''") + "'").join(' ')
    wrapper = await mkdtemp(join(launch.privateHome, 'acp-argv-'))
    const file = join(wrapper, 'agent')
    await writeFile(file, '#!/bin/sh\n' + (launch.runtime === 'node' ? 'export ELECTRON_RUN_AS_NODE=1\n' : '') + 'exec ' + quoted + ' "$@"\n', { mode: 0o700 })
    return file
  }
  signal.throwIfAborted()
  try {
    if (input.tools.length) bridge = await toolServer(services, input.tools, options.requireClaudeToolId)
    const config = await options.configure(input, bridge?.url, executable)
    prefix = config.prefixInstructions && input.instructions ? input.instructions + '\n\n' : ''
    const env = acpChildEnvironment(config.env ?? process.env)
    const { AcpAgent } = await import('@mastra/acp')
    const command = options.guard ?? config.command
    const args = options.guard ? ['--ledger', join(launch.privateHome, 'owned-processes'), config.command, ...config.args ?? []] : config.args
    signal.throwIfAborted()
    agent = new AcpAgent({
      id: 'boai-employee', description: 'BOAI employee', command, args,
      cwd: launch.cwd, env, model: config.model, initialize: { clientCapabilities: options.codex || options.requireClaudeToolId ? { elicitation: { form: {} } } : {} },
      session: { mcpServers: bridge ? [{ type: 'http', name: 'boai', url: bridge.url, headers: [] }] : [], ...config.session },
      createClient: client => ({
        async extMethod(method, params) {
          if (method !== '_boai/skillsBeforeThread' || !options.codexSkillIdentity || initialSkills || agent?.connection.sessionId) throw new Error('未请求的 ACP 扩展')
          initialSkills = await options.codexSkillIdentity(params, signal)
          return {}
        },
        async unstable_createElicitation(request) {
          if (!(options.codex || options.requireClaudeToolId) || !acceptTurn || signal.aborted || request.mode !== 'form' ||
            !('sessionId' in request) || request.sessionId !== agent?.connection.sessionId || !request.toolCallId) return { action: 'cancel' }
          const accept = acceptTurn
          try {
            await accept()
            if (accept !== acceptTurn || signal.aborted) return { action: 'cancel' }
            return await requestAcpInput(services, request, !!options.codex)
          } catch (error) {
            if (signal.aborted) return { action: 'cancel' }
            throw error
          }
        },
        sessionUpdate: notification => {
          const { update, sessionId } = notification
          if (!agent?.connection.sessionId || sessionId === agent.connection.sessionId) {
            if (messageIds && update.sessionUpdate === 'agent_message_chunk' && update.content.type === 'text') messageIds.push(update.messageId)
            notifiedSession = sessionId
            if (beginTurn && update.sessionUpdate === 'session_info_update' && sessionId === agent?.connection.sessionId) {
              const meta = update._meta?.codex as { activeTurnId?: string; userAgent?: string } | undefined
              if (typeof meta?.activeTurnId === 'string' && meta.activeTurnId) beginTurn(meta.activeTurnId, meta.userAgent)
            }
            if (update.sessionUpdate === 'usage_update') used = update.used
            // Read the phase before Mastra flattens message chunks into text.
            // Keep commentary in the ordered event stream, outside the answer.
            if (options.codex && update.sessionUpdate === 'agent_message_chunk') {
              const phase = (update._meta?.codex as { phase?: string } | undefined)?.phase
              if (phase === 'commentary') {
                return client.sessionUpdate({ sessionId, update: { ...update, sessionUpdate: 'agent_thought_chunk' } })
              }
              if (phase === 'final_answer' && update.content.type === 'text' && !signal.aborted) preview?.(update.content.text)
            }
            if (update.sessionUpdate === 'available_commands_update') {
              compactCommand = update.availableCommands.some(command => command.name === 'compact')
              commandsReceived = true
              resolveCommands()
            }
          }
          return client.sessionUpdate(notification)
        },
        requestPermission: request => client.requestPermission(request),
        async extNotification() { /* The UI consumes standard ACP session updates. */ },
      }),
      async onPermissionRequest(request) {
        if (!acceptTurn || signal.aborted || request.sessionId !== agent?.connection.sessionId) return { outcome: { outcome: 'cancelled' } }
        await acceptTurn()
        return requestAcpPermission(services, request)
      },
    })
    signal.addEventListener('abort', abort, { once: true })
    // In Mastra 0.4.5 an idle child exit leaves sessionId populated and
    // disconnect() does not wait for exit. Observe only this synchronous spawn.
    const children: ChildProcess[] = []
    const observe = (event: unknown) => children.push((event as { process: ChildProcess }).process)
    const spawns = channel('child_process')
    spawns.subscribe(observe)
    let ready
    try { ready = agent.getAvailableModels() }
    finally { spawns.unsubscribe(observe) }
    const child = children.find(item => item.spawnfile === command && item.spawnargs[2] === args?.[1])
    if (onExit) child?.once('close', onExit)
    if (options.guard) {
      if (!child) {
        void ready.catch(() => {})
        throw new Error('无法核对 ACP 进程监督句柄')
      }
      exited = new Promise<void>(resolve => child.once('close', () => resolve()))
    }
    const models = await ready
    signal.throwIfAborted()
    const sessionId = agent.connection.sessionId
    if (!sessionId || (config.expectedSession && config.expectedSession !== sessionId)) throw new Error('ACP 未确认所请求的会话')
    return { sessionId, models, ...(initialSkills ? { initialSkills, readSkills: () => codexExtension('_boai/sessionSkills', {}) } : {}), submit, closeSession, compactableUsage, compact,
      get connected() { return !!agent?.connection.sessionId && (!child || child.exitCode === null && child.signalCode === null) },
      finishTurn: () => bridge?.drain(), ...(!input.ephemeral && config.reference ? { resumeRef: config.reference + sessionId } : {}) }
  } catch (error) { await closeSession(); throw error }
  async function submit(input: RuntimeSubmission, onSubmitted?: () => Promise<void>, onPreview?: (text: string) => void,
    onTurn?: (id: string, send: (messageId: string, text: string) => Promise<void>, userAgent?: string) => Promise<void>): Promise<{ text: string; contextWindowTokens?: number }> {
    if (!agent || closed || maintenance || acceptTurn) throw new Error('ACP 话题尚未就绪')
    signal.throwIfAborted()
    let receipt: Promise<void> | undefined
    let ready: Promise<void> | undefined
    const accept = () => receipt ??= Promise.resolve(ready).then(() => services.emit({ type: 'input.accepted', requestId: input.requestId }))
    acceptTurn = accept
    if (options.codex && onTurn) beginTurn = (turnId, userAgent) => {
      beginTurn = undefined
      ready = onTurn(turnId, async (messageId, text) => {
        signal.throwIfAborted()
        if (acceptTurn !== accept) throw new Error('原轮次已结束')
        const ack = await codexExtension('_session/steering', {
          expectedTurnId: turnId, clientUserMessageId: messageId, prompt: [{ type: 'text', text }],
        })
        if (ack.outcome !== 'injected' || ack.turnId !== turnId) throw new Error('补充输入未获得原轮次确认')
      }, userAgent)
      void ready.catch(disconnect)
    }
    // Mastra emits text without its ACP messageId. Keep IDs in stream order
    // to distinguish Claude narration from a subsequent final message.
    if (options.requireClaudeToolId) messageIds = []
    let partial = ''
    if (onPreview) preview = delta => { partial += delta; onPreview(partial) }
    bridge?.beginTurn(input.requestId)
    try {
      await onSubmitted?.()
      signal.throwIfAborted()
      return await streamAcpTurn(agent, services, input.requestId, prefix + input.text, acceptTurn, options.nativeToolName, options.pi, messageIds)
    } finally { messageIds = undefined; beginTurn = undefined; preview = undefined; acceptTurn = undefined; bridge?.endTurn(); await ready }
  }
  function compactableUsage() { return compactCommand && notifiedSession === agent?.connection.sessionId ? used : 0 }
  async function compact(signal: AbortSignal) {
    signal.throwIfAborted()
    if (!commandsReceived && !closed && agent) {
      let timeout: NodeJS.Timeout | undefined
      try { await Promise.race([commandUpdate, new Promise<void>(resolve => { timeout = setTimeout(resolve, 3000) })]) }
      finally { clearTimeout(timeout) }
    }
    signal.throwIfAborted()
    if (!agent || closed || acceptTurn || maintenance || !compactCommand || notifiedSession !== agent.connection.sessionId) return
    maintenance = true
    try { await agent.connection.prompt('/compact', signal) } finally { maintenance = false }
  }
}
