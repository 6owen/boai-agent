/*
 * [INPUT]: One BOAI-owned launch received over private parent IPC.
 * [OUTPUT]: Authenticated local Paseo endpoint with run-scoped Claude CLI grants.
 * [POS]: Isolated worker running the pinned upstream server with its public bootstrap API.
 * [PROTOCOL]: Update the runtime-plugins map when the integration changes.
 */
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { acquireTopicHome } from './topic-home.mjs'
import { setEnvironmentData } from 'node:worker_threads'
import { BUILTIN_PROVIDER_IDS, createPaseoDaemon, createRootLogger, hashDaemonPassword, loadConfig } from '@getpaseo/server'

// Each child serves one private daemon. Prepare its credential while the composer is open.
const password = randomBytes(32).toString('hex')
const passwordHash = hashDaemonPassword(password)

let daemon, topic, startup
async function shutdown() {
  // A crashed parent cannot enforce its graceful-stop deadline. Bound this worker's own exit too.
  const finish = code => { try { topic?.release() } finally { process.exit(code) } }
  const deadline = setTimeout(() => finish(1), 5000)
  try {
    await startup
    await daemon?.stop()
  } finally {
    clearTimeout(deadline)
    finish(0)
  }
}

process.once('disconnect', () => void shutdown())
process.once('message', input => {
  startup = start(input).catch(error => {
    if (process.connected) process.send({ error: error.message })
  })
})

async function start({ home, temporaryRoot, unpublished, provider, providerId, command, sessionOpen, launchContext }) {
  // A preloaded child has only OS defaults. Bind the verified turn before opening any topic or provider.
  if (launchContext) {
    process.chdir(launchContext.cwd)
    for (const key of Object.keys(process.env)) if (!(key in launchContext.env)) delete process.env[key]
    Object.assign(process.env, launchContext.env)
  }
  topic = acquireTopicHome({ home, temporaryRoot, unpublished })
  home = topic.home
  if (topic.temporary) {
    process.env.PASEO_HOME = home
    if (process.connected) process.send({ temporaryHome: home })
  }
  const pluginDirectory = fileURLToPath(new URL('./session-context', import.meta.url)).replace(/app\.asar(?=[/\\])/, 'app.asar.unpacked')
  const providers = Object.fromEntries(BUILTIN_PROVIDER_IDS.map(id => [id, { enabled: false }]))
  providers[providerId] = {
    ...(provider === 'acp' ? { extends: 'acp', options: { clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false } } } : {}),
    command, label: 'BOAI', enabled: true, paseoTools: { enabled: false },
  }
  const context = { ...sessionOpen, providerId, ready: false }
  setEnvironmentData('boai.paseo.session-open', context)
  const config = {
    ...loadConfig(home, { env: { PASEO_DICTATION_ENABLED: 'false', PASEO_VOICE_MODE_ENABLED: 'false' }, cli: { listen: '127.0.0.1:0', relayEnabled: false, webUiEnabled: false, mcpEnabled: false, mcpInjectIntoAgents: false } }),
    auth: { password: passwordHash }, usageEnabled: false, browserToolsEnabled: false,
    resumeOnStartup: false, relayEnabledMutable: false, configReload: undefined, metadataGeneration: { providers: [] },
    pluginsEnabled: false, plugins: {},
    agentProviderSettings: { [providerId]: { command: { mode: 'replace', argv: command } } }, providerOverrides: providers,
  }
  const logger = createRootLogger({ level: 'warn', format: 'json' }, { file: false })
  const plugin = { id: 'boai-session-context', directory: pluginDirectory }
  const builtinPlugins = { ids: new Set([plugin.id]), async load(startPlugin) { await startPlugin(plugin) } }
  daemon = await createPaseoDaemon(config, logger, { builtinPlugins, lazyTerminalWorker: true })
  await daemon.start()
  if (!context.ready) throw new Error('BOAI session context hook did not start')
  const target = daemon.getListenTarget()
  if (target?.type !== 'tcp' || target.host !== '127.0.0.1' || !target.port) throw new Error('Private Paseo endpoint unavailable')
  process.on('message', async request => {
    try {
      await control(daemon.agentManager, providerId, request)
      if (process.connected) process.send({ requestId: request.requestId, accepted: true })
    } catch (error) {
      if (process.connected) process.send({ requestId: request.requestId, error: error.message })
    }
  })
  if (process.connected) process.send({ port: target.port, password })
}

async function control(manager, providerId, request) {
  if (request.kind === 'publish-topic') return topic.publish()
  if (request.kind === 'pi-follow-up' || request.kind === 'pi-verify-gateway') {
    const { runPiControl } = await import('./pi-controls.mjs')
    return runPiControl(manager, providerId, request)
  }
  if (request.kind === 'acp-verify-model' && providerId === 'boai-acp') {
    const { verifyAcpModel } = await import('./acp-controls.mjs')
    return verifyAcpModel(manager, request.agentId, request.modelId)
  }
  if (request.kind === 'claude-cli-environment' && providerId === 'claude') {
    const agent = manager.getAgent(request.agentId)
    const session = agent?.session?.[Symbol.for('boai.paseo.native-session')]
    if (!session || agent.activeForegroundTurnId || agent.activeTurnId) throw new Error('Claude CLI 凭据只能在原会话空闲时更新')
    // Paseo keeps its SDK Query alive and reuses harnessEnvironment if the CLI relaunches.
    Object.assign(session.harnessEnvironment, request.env)
    const query = await session.ensureQuery()
    try { await query.applyFlagSettings({ env: request.env }) }
    catch { throw new Error('Claude 未确认新一轮的员工 CLI 凭据') }
    return
  }
  if (request.kind !== 'steer') throw new Error('当前会话不支持此操作')

  // The turn check and upstream admission capture happen in a single event-loop turn.
  const agent = manager.getAgent(request.agentId)
  if (!request.expectedTurnId || (agent?.activeForegroundTurnId ?? agent?.activeTurnId) !== request.expectedTurnId) {
    throw new Error('原生执行轮次已变化')
  }
  const result = await manager.steerAgentRun(request.agentId, request.text, { clientMessageId: request.messageId })
  if (result.status !== 'accepted') throw new Error('原生执行未接受本轮补充')
}
