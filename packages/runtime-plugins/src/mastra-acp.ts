/* One stock Mastra connection per live ACP session. The active BOAI turn owns its tools and approvals. */
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import type { AcpAgent, CreateACPToolOptions } from '@mastra/acp'
import type { RuntimeServices, RuntimeSessionInput, RuntimeSubmission } from '@boai/runtime-plugin-sdk'
import { requestAcpPermission, streamAcpTurn } from './acp-turn'
import { toolServer } from './tool-server'

// Installed provider modules can live outside the application. Resolve host dependencies next to its runner.
const host = createRequire(process.env.BOAI_RUNTIME_PLUGIN_BUNDLE ? resolve(process.env.BOAI_RUNTIME_PLUGIN_BUNDLE, 'runner.mjs') : import.meta.url)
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
export type AcpDriverOptions = {
  requireClaudeToolId?: boolean
  nativeToolName?: Parameters<typeof streamAcpTurn>[5]
  configure(input: RuntimeSessionInput, toolUrl: string | undefined,
    executable: (extra?: string[]) => Promise<string>): Promise<LaunchOptions> | LaunchOptions
}
export function createMastraAcpDriver(services: RuntimeServices, options: AcpDriverOptions) {
  const { launch, signal } = services
  let models: Awaited<ReturnType<AcpAgent['getAvailableModels']>> = []
  let agent: AcpAgent | undefined, bridge: Awaited<ReturnType<typeof toolServer>> | undefined
  let acceptTurn: (() => Promise<void>) | undefined
  let timer: NodeJS.Timeout | undefined, wrapper: string | undefined
  let prefix = '', closed = false
  let used = 0, compactCommand = false, maintenance = false
  let notifiedSession = ''
  let commandsReceived = false
  let resolveCommands!: () => void
  const commandUpdate = new Promise<void>(resolve => { resolveCommands = resolve })
  function disconnect() { agent?.connection.disconnect() }
  async function interrupt() { await agent?.connection.cancel() }
  function abort() {
    if (!acceptTurn) return disconnect()
    void interrupt().catch(disconnect)
    timer = setTimeout(disconnect, 1000).unref()
  }
  async function closeSession() {
    closed = true
    signal.removeEventListener('abort', abort)
    clearTimeout(timer)
    disconnect()
    try { await bridge?.close() } finally { if (wrapper) await rm(wrapper, { recursive: true, force: true }) }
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
  async function openSession(input: RuntimeSessionInput & { ephemeral?: boolean }) {
    signal.throwIfAborted()
    try {
      if (input.tools.length) bridge = await toolServer(services, input.tools, options.requireClaudeToolId)
      const config = await options.configure(input, bridge?.url, executable)
      prefix = config.prefixInstructions && input.instructions ? input.instructions + '\n\n' : ''
      const env = acpChildEnvironment(config.env ?? process.env)
      const { AcpAgent } = host('@mastra/acp') as typeof import('@mastra/acp')
      signal.throwIfAborted()
      agent = new AcpAgent({
        id: 'boai-employee', description: 'BOAI employee', command: config.command, args: config.args,
        cwd: launch.cwd, env, model: config.model, initialize: { clientCapabilities: {} },
        session: { mcpServers: bridge ? [{ type: 'http', name: 'boai', url: bridge.url, headers: [] }] : [], ...config.session },
        createClient: client => ({
          sessionUpdate: notification => {
            const { update, sessionId } = notification
            if (!agent?.connection.sessionId || sessionId === agent.connection.sessionId) {
              notifiedSession = sessionId
              if (update.sessionUpdate === 'usage_update') used = update.used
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
      models = await agent.getAvailableModels()
      signal.throwIfAborted()
      const sessionId = agent.connection.sessionId
      if (!sessionId || (config.expectedSession && config.expectedSession !== sessionId)) throw new Error('ACP 未确认所请求的会话')
      return { sessionId, ...(!input.ephemeral && config.reference ? { resumeRef: config.reference + sessionId } : {}) }
    } catch (error) { await closeSession(); throw error }
  }
  async function submit(input: RuntimeSubmission, onSubmitted?: () => Promise<void>): Promise<{ text: string; reportedModelId?: string }> {
    if (!agent || closed || maintenance || acceptTurn) throw new Error('ACP 话题尚未就绪')
    signal.throwIfAborted()
    let receipt: Promise<void> | undefined
    acceptTurn = () => receipt ??= Promise.resolve().then(() => services.emit({ type: 'input.accepted', requestId: input.requestId }))
    bridge?.beginTurn(input.requestId)
    try {
      await onSubmitted?.()
      signal.throwIfAborted()
      return await streamAcpTurn(agent, services, input.requestId, prefix + input.text, acceptTurn, options.nativeToolName)
    } finally { acceptTurn = undefined; bridge?.endTurn() }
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
  return { openSession, submit, closeSession, interrupt, compactableUsage, compact, models: () => models, inspect: async () => ({ state: acceptTurn ? 'running' as const : 'idle' as const }),
    readyToReuse: () => !closed && !!agent?.connection.sessionId && !acceptTurn, finishTurn: () => bridge?.drain() }
}
