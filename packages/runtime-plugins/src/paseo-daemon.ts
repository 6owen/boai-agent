/*
 * [INPUT]: A verified BOAI launch, persistent topic scope and current run authorization.
 * [OUTPUT]: One connected Paseo API with native lifecycle controls, stopped on close or parent exit.
 * [POS]: BOAI's only owner of the Paseo worker process and pinned daemon-only controls.
 * [PROTOCOL]: Update src/.folder.md when changing the contract.
 */
import type { ClaudeWorkerStandby } from './claude-worker-standby'
import { fork } from 'node:child_process'
import { paseoHostWorkerPath } from './paseo-host-path'
import { createHash, randomUUID } from 'node:crypto'
import { rm } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import type { PaseoApi } from '@getpaseo/client'
import type { DaemonClient } from '@getpaseo/client/internal/daemon-client'
import type { RuntimeLaunch } from '@boai/runtime-plugin-sdk'

export interface PaseoDaemonInput {
  provider: 'acp' | 'pi' | 'claude'
  launch: RuntimeLaunch
  scope: string
  ephemeral?: boolean
  unpublished?: boolean
  bundleRoot?: string
  standby?: ClaudeWorkerStandby
  sessionOpen: { instructions: string; mcpUrl?: string }
  env?: NodeJS.ProcessEnv
  signal?: AbortSignal
}
interface SessionControls { modeId?: string; thinkingOptionId?: string; modelId?: string }
export interface PaseoDaemonLease {
  isAlive(): boolean
  publish(): Promise<void>
  client: PaseoApi
  providerId: string
  createDefaultSession(cwd: string, controls?: SessionControls): Promise<string>
  applySessionConfig(agentId: string, controls: SessionControls): Promise<void>
  importSession(providerHandleId: string, cwd: string): Promise<string>
  steer(agentId: string, expectedTurnId: string, messageId: string, text: string): Promise<void>
  followUpPi(agentId: string, expectedTurnId: string, text: string): Promise<void>
  verifyPiGateway(agentId: string, source: { providerId: string; modelId: string; baseUrl: string }): Promise<void>
  verifyAcpModel(agentId: string, modelId: string): Promise<void>
  updateClaudeCliEnvironment(agentId: string, env: NodeJS.ProcessEnv): Promise<void>
  stop(agentId: string): Promise<void>
  close(): Promise<void>
}

// Resolve from the trusted host, including when a first-party plugin is installed elsewhere.
export async function loadPaseoClient(worker: string) {
  const requireFromHost = createRequire(worker)
  return Promise.all([
    import(pathToFileURL(requireFromHost.resolve('@getpaseo/client')).href) as Promise<typeof import('@getpaseo/client')>,
    import(pathToFileURL(requireFromHost.resolve('@getpaseo/client/internal/daemon-client')).href) as Promise<typeof import('@getpaseo/client/internal/daemon-client')>,
  ] as const)
}

export async function openPaseoDaemon(input: PaseoDaemonInput): Promise<PaseoDaemonLease> {
  const { launch, signal } = input
  signal?.throwIfAborted()
  if (!input.scope.trim()) throw new Error('Paseo requires a topic scope')
  if (input.unpublished && (input.ephemeral || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(input.scope))) {
    throw new Error('A new durable Paseo topic requires its own random scope')
  }
  const identity = createHash('sha256').update(JSON.stringify([input.scope, input.provider, launch.executable, launch.runtime, launch.args])).digest('hex')
  const home = join(launch.privateHome, 'paseo', identity)
  const providerId = input.provider === 'acp' ? 'boai-acp' : input.provider
  const command = launch.runtime === 'node' ? [process.execPath, launch.executable, ...launch.args] : [launch.executable, ...launch.args]
  // Installed extension modules may reside outside the application. Their trusted runner is always in the host bundle.
  const bundle = input.bundleRoot ?? process.env.BOAI_RUNTIME_PLUGIN_BUNDLE ?? dirname(resolve(process.argv[1]))
  const worker = paseoHostWorkerPath(bundle)
  const [sdk, wire] = await loadPaseoClient(worker)
  const env = { ...(input.env ?? process.env) }
  for (const key of Object.keys(env)) if (key.startsWith('PASEO_')) delete env[key]
  signal?.throwIfAborted()
  const launchEnv = { ...env, PASEO_HOME: home, ELECTRON_RUN_AS_NODE: '1' }
  const prepared = input.standby?.take(worker)
  const child = prepared ?? fork(worker, [], {
    execArgv: [], cwd: launch.cwd, stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    env: launchEnv,
  })
  const exited = new Promise<void>(resolveExit => {
    child.once('exit', () => resolveExit())
    child.once('error', () => { if (!child.pid) resolveExit() })
  })
  let transport: DaemonClient | undefined
  let api: PaseoApi | undefined
  let temporaryHome: string | undefined
  let closing: Promise<void> | undefined
  const abort = () => { void close().catch(() => {}) }
  function close(): Promise<void> {
    return closing ??= (async () => {
      signal?.removeEventListener('abort', abort)
      try { await api?.dispose() } finally {
        try { await transport?.close() } finally {
          if (child.connected) child.disconnect()
          const timer = setTimeout(() => child.kill('SIGKILL'), 5000)
          try { await exited } finally {
            clearTimeout(timer)
            if (temporaryHome) await rm(temporaryHome, { recursive: true, force: true, maxRetries: 3 })
          }
        }
      }
    })()
  }
  try {
    const { port, password } = await new Promise<{ port: number; password: string }>((resolveEndpoint, reject) => {
      child.once('error', reject)
      child.once('exit', () => reject(new Error('Private Paseo process exited before startup completed')))
      child.on('message', function onStartup(reply) {
        const result = reply as { error?: string; port?: number; password?: string; temporaryHome?: string }
        if (input.ephemeral && result.temporaryHome) {
          const location = resolve(result.temporaryHome)
          if (dirname(location) === resolve(launch.privateHome) && /^paseo-once-[A-Za-z0-9]{6}$/.test(basename(location))) {
            temporaryHome = location
            return
          }
          reject(new Error('Invalid private temporary Paseo home'))
          return
        }
        child.off('message', onStartup)
        if (result.error || !result.port || !result.password) reject(new Error(result.error || 'Invalid Paseo endpoint'))
        else resolveEndpoint({ port: result.port, password: result.password })
      })
      signal?.addEventListener('abort', abort, { once: true })
      if (signal?.aborted) abort()
      else child.send({ ...(prepared ? { launchContext: { cwd: launch.cwd, env: launchEnv } } : {}), home, unpublished: input.unpublished, temporaryRoot: input.ephemeral ? resolve(launch.privateHome) : undefined, provider: input.provider, providerId, command, sessionOpen: input.sessionOpen }, error => { if (error) reject(error) })
    })
    signal?.throwIfAborted()
    const raw = new wire.DaemonClient({ url: `ws://127.0.0.1:${port}/ws`, password, clientId: randomUUID(), clientType: 'cli', reconnect: { enabled: true, baseDelayMs: 100, maxDelayMs: 1000 } })
    transport = raw
    void exited.then(() => raw.close()).catch(() => {})
    await raw.connect()
    api = sdk.createPaseoApi(raw)
    const admissions = new Map<string, (error?: Error) => void>()
    child.on('message', message => {
      const reply = message as { requestId?: string; accepted?: boolean; error?: string }
      if (!reply.requestId) return
      admissions.get(reply.requestId)?.(reply.accepted ? undefined : new Error(reply.error ?? '原生控制回执未确认'))
      admissions.delete(reply.requestId)
    })
    void exited.then(() => {
      for (const finish of admissions.values()) finish(new Error('Paseo 已退出，原生控制回执未知'))
      admissions.clear()
    })
    async function control(request: object) {
      if (!child.connected) throw new Error('原生执行连接已关闭')
      const requestId = randomUUID()
      await new Promise<void>((resolveRequest, reject) => {
        admissions.set(requestId, error => error ? reject(error) : resolveRequest())
        child.send({ ...request, requestId }, error => {
          if (error) { admissions.delete(requestId); reject(error) }
        })
      })
    }
    return {
      isAlive: () => !closing && child.connected && child.exitCode === null && child.signalCode === null,
      client: api, providerId, close, publish: () => control({ kind: 'publish-topic' }),
      async createDefaultSession(cwd, controls) {
        const config = { provider: providerId, cwd, modeId: controls?.modeId,
          thinkingOptionId: controls?.thinkingOptionId, model: controls?.modelId }
        return (await raw.createAgent({ config })).id
      },
      async applySessionConfig(agentId, controls) {
        if (controls.modeId || controls.thinkingOptionId || controls.modelId !== undefined) await raw.applyAgentConfig(agentId, controls)
      },
      async importSession(providerHandleId, cwd) { return (await raw.importAgent({ providerId, providerHandleId, cwd })).id },
      steer: (agentId, expectedTurnId, messageId, text) => control({ kind: 'steer', agentId, expectedTurnId, messageId, text }),
      followUpPi: (agentId, expectedTurnId, text) => control({ kind: 'pi-follow-up', agentId, expectedTurnId, text }),
      verifyPiGateway: (agentId, source) => control({ kind: 'pi-verify-gateway', agentId, source }),
      verifyAcpModel: (agentId, modelId) => control({ kind: 'acp-verify-model', agentId, modelId }),
      updateClaudeCliEnvironment(agentId, env) {
        // Only the scoped employee transport changes between turns. Send empty values to clear an absent grant.
        return control({ kind: 'claude-cli-environment', agentId, env: {
          BOAI_CLI_EMPLOYEE_RUN: env.BOAI_CLI_EMPLOYEE_RUN || 'unavailable',
          BOAI_CLI_NODE: env.BOAI_CLI_NODE ?? '', BOAI_CLI_TOOL_CLIENT: env.BOAI_CLI_TOOL_CLIENT ?? '',
          BOAI_SERVER_URL: env.BOAI_SERVER_URL ?? '', BOAI_SERVER_TOKEN: env.BOAI_SERVER_TOKEN ?? '',
        } })
      },
      async stop(id) { await raw.cancelAgent(id) },
    }
  } catch (error) {
    await close()
    throw error
  }
}
