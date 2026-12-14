/*
 * [OUTPUT]: 不支持原生 resume 的程序只取得本轮临时存储。
 * [INPUT]: Verified ACP executable and runtime services for the employee's execution.
 * [OUTPUT]: Real ACP version/capability handshake and Mastra ACP employee sessions.
 * [POS]: ACP provider entry for installed declaration packages and the bundled OpenCode plugin.
 * [PROTOCOL]: Update Header and src/.folder.md when changing provider support.
 */
import { Readable, Writable } from 'node:stream'
import { ClientSideConnection, ndJsonStream, PROTOCOL_VERSION } from '@agentclientprotocol/sdk'
import type { RuntimeLaunch, RuntimeProbe, RuntimeServices } from '@boai/runtime-plugin-sdk'
import type { AcpOptions } from './mastra-acp'
import { launchNative } from './transport'

/** Initialize the selected binary itself. A daemon version or a configured model is not a provider handshake. */
export async function probeAcp(services: Pick<RuntimeServices, 'launch' | 'signal'>, env?: NodeJS.ProcessEnv, guard?: string): Promise<RuntimeProbe> {
  services.signal.throwIfAborted()
  const child = launchNative(services.launch, services.launch.args, env, guard)
  const exit = new Promise<void>(resolve => child.once('close', () => resolve()))
  let abort!: () => void
  const stopped = new Promise<never>((_, reject) => {
    abort = () => reject(services.signal.reason)
    child.once('error', reject)
    child.once('close', () => reject(new Error('ACP握手前程序退出')))
  })
  services.signal.addEventListener('abort', abort, { once: true })
  child.stdin.on('error', () => {})
  child.stderr.resume()
  const connection = new ClientSideConnection(() => ({
    requestPermission: async () => ({ outcome: { outcome: 'cancelled' as const } }),
    sessionUpdate: async () => {},
  }), ndJsonStream(Writable.toWeb(child.stdin), Readable.toWeb(child.stdout) as ReadableStream<Uint8Array>))

  try {
    const initialized = await Promise.race([
      connection.initialize({
        protocolVersion: PROTOCOL_VERSION,
        clientInfo: { name: 'boai-agent', version: '0.2.2' },
        clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false },
      }),
      stopped,
    ])
    if (initialized.protocolVersion !== PROTOCOL_VERSION || !initialized.agentInfo?.version) {
      throw new Error('ACP协议或程序版本不可验证')
    }
    const capabilities = initialized.agentCapabilities
    return {
      name: initialized.agentInfo.name,
      version: initialized.agentInfo.version,
      protocolVersion: initialized.protocolVersion,
      capabilities: {
        chat: 'supported',
        resume: 'unsupported',
        images: 'unsupported',
        tools: capabilities?.mcpCapabilities?.http ? 'supported' : 'unsupported',
        actions: 'supported',
        steer: 'unsupported',
        followUp: 'unsupported',
      },
    }
  } finally {
    services.signal.removeEventListener('abort', abort)
    child.kill('SIGTERM')
    const timer = setTimeout(() => child.kill('SIGKILL'), 1000)
    try { await exit } finally { clearTimeout(timer) }
  }
}

export function standardAcpOptions(launch: RuntimeLaunch, env: NodeJS.ProcessEnv, model = launch.modelId): AcpOptions {
  return { configure() {
    const node = launch.runtime === 'node'
    return { command: node ? process.execPath : launch.executable,
      args: node ? [launch.executable, ...launch.args] : launch.args,
      env: { ...env, ...(node ? { ELECTRON_RUN_AS_NODE: '1' } : {}) },
      model: model || undefined, prefixInstructions: true }
  } }
}
