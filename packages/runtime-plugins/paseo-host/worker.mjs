/*
 * [INPUT]: One BOAI-owned launch received over private parent IPC.
 * [OUTPUT]: An authenticated loopback Paseo endpoint backed by the original provider.
 * [POS]: Isolated worker running the pinned upstream server with its public bootstrap API.
 * [PROTOCOL]: Update the runtime-plugins map when the integration changes.
 */
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { setEnvironmentData } from 'node:worker_threads'
import { BUILTIN_PROVIDER_IDS, createPaseoDaemon, createRootLogger, hashDaemonPassword, loadConfig } from '@getpaseo/server'

let daemon, lock, startup, temporaryHome
async function shutdown() {
  // A crashed parent cannot enforce its graceful-stop deadline. Bound this worker's own exit too.
  const deadline = setTimeout(() => {
    try { if (temporaryHome) rmSync(temporaryHome, { recursive: true, force: true }) }
    finally { process.exit(1) }
  }, 5000)
  try {
    await startup
    await daemon?.stop()
  } finally {
    try {
      lock?.close()
      if (temporaryHome) await rm(temporaryHome, { recursive: true, force: true, maxRetries: 3 })
    } finally {
      clearTimeout(deadline)
      process.exit(0)
    }
  }
}

process.once('disconnect', () => void shutdown())
process.once('message', input => {
  startup = start(input).catch(error => {
    if (process.connected) process.send({ error: error.message })
  })
})

async function start({ home, temporaryRoot, provider, providerId, command, password, sessionOpen }) {
  if (temporaryRoot) {
    await mkdir(temporaryRoot, { recursive: true, mode: 0o700 })
    temporaryHome = await mkdtemp(join(temporaryRoot, 'paseo-once-'))
    home = temporaryHome
    process.env.PASEO_HOME = home
    if (process.connected) process.send({ temporaryHome })
  } else {
    await mkdir(home, { recursive: true, mode: 0o700 })
  }
  // The OS releases this independent lock when the owning process dies. Never take over a live topic.
  lock = new DatabaseSync(join(home, 'owner.sqlite'))
  lock.exec('BEGIN EXCLUSIVE')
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
    auth: { password: hashDaemonPassword(password) }, usageEnabled: false, browserToolsEnabled: false,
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
  if (process.connected) process.send({ port: target.port })
}

async function control(manager, providerId, request) {
  if (request.kind === 'pi-follow-up' || request.kind === 'pi-verify-gateway') {
    const { runPiControl } = await import('./pi-controls.mjs')
    return runPiControl(manager, providerId, request)
  }
  if (request.kind === 'acp-verify-model' && providerId === 'boai-acp') {
    const { verifyAcpModel } = await import('./acp-controls.mjs')
    return verifyAcpModel(manager, request.agentId, request.modelId)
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
