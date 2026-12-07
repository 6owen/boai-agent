/*
 * [OUTPUT]: 不支持原生 resume 的程序只取得本轮临时存储。
 * [INPUT]: Verified ACP executable and runtime services for the employee's execution.
 * [OUTPUT]: Real ACP version/capability handshake and Mastra ACP employee sessions.
 * [POS]: ACP provider entry for installed declaration packages and the bundled OpenCode plugin.
 * [PROTOCOL]: Update Header and src/.folder.md when changing provider support.
 */
import { Readable, Writable } from 'node:stream'
import { ClientSideConnection, ndJsonStream, PROTOCOL_VERSION } from '@agentclientprotocol/sdk'
import type { RuntimeModelProtocol, RuntimeProbe, RuntimeProvider, RuntimeServices } from '@boai/runtime-plugin-sdk'
import { createMastraAcpDriver } from './mastra-acp'
import { launchNative } from './transport'

export const runtimeApiVersion = 1

/** Initialize the selected binary itself. A daemon version or a configured model is not a provider handshake. */
export async function probeAcp(services: RuntimeServices, env?: NodeJS.ProcessEnv): Promise<RuntimeProbe> {
  services.signal.throwIfAborted()
  const child = launchNative(services.launch, services.launch.args, env)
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

export function createRuntime(services: RuntimeServices, native: {
  env?: NodeJS.ProcessEnv
  modelId?: string
  modelSource?: { protocol: RuntimeModelProtocol; modelId: string }
} = {}): RuntimeProvider {
  const { launch } = services
  const driver = createMastraAcpDriver(services, { configure() {
    return { command: launch.runtime === 'node' ? process.execPath : launch.executable,
      args: launch.runtime === 'node' ? [launch.executable, ...launch.args] : launch.args,
      env: { ...(native.env ?? process.env), ...(launch.runtime === 'node' ? { ELECTRON_RUN_AS_NODE: '1' } : {}) },
      model: native.modelId || launch.modelId || undefined, prefixInstructions: true }
  } })
  let handshake: Promise<RuntimeProbe> | undefined
  const probe = () => handshake ??= probeAcp(services, native.env)

  return {
    ...driver,
    probe,
    async openSession(input) {
      const { capabilities } = await probe()
      if (input.tools.length && capabilities.tools !== 'supported') throw new Error('此ACP程序未声明HTTP MCP；当前BOAI产品工具桥不可用')
      if (input.resumeRef && capabilities.resume !== 'supported') throw new Error('此ACP程序不支持续用原会话')
      return { ...await driver.openSession(input), ...(native.modelSource ? { modelSource: native.modelSource } : {}) }
    },
    async submit(input) {
      const { capabilities } = await probe()
      if (input.images.length && capabilities.images !== 'supported') throw new Error('此ACP程序不支持图片输入')
      return driver.submit(input)
    },
  }
}
