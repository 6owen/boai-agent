/*
 * [OUTPUT]: 不支持原生 resume 的程序只取得本轮临时存储。
 * [INPUT]: Verified ACP executable and runtime services for the employee's execution.
 * [OUTPUT]: Real ACP version/capability handshake and Paseo-owned employee sessions.
 * [POS]: ACP provider entry for installed declaration packages and the bundled OpenCode plugin.
 * [PROTOCOL]: Update Header and src/.folder.md when changing provider support.
 */
import { once } from 'node:events'
import { Readable, Writable } from 'node:stream'
import { ClientSideConnection, ndJsonStream, PROTOCOL_VERSION } from '@agentclientprotocol/sdk'
import type { RuntimeModelProtocol, RuntimeProbe, RuntimeProvider, RuntimeServices } from '@boai/runtime-plugin-sdk'
import { createPaseoSessionDriver } from './paseo'
import { launchNative } from './transport'

export const runtimeApiVersion = 1

/** Initialize the selected binary itself. A daemon version or a configured model is not a provider handshake. */
async function probeAcp(services: RuntimeServices, env?: NodeJS.ProcessEnv): Promise<RuntimeProbe> {
  services.signal.throwIfAborted()
  const child = launchNative(services.launch, services.launch.args, env)
  const exit = new Promise<void>(resolve => child.once('close', () => resolve()))
  const stopped = once(child, 'close', { signal: services.signal }).then(() => { throw new Error('ACP握手前程序退出') })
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
        resume: capabilities?.loadSession ? 'supported' : 'unsupported',
        images: capabilities?.promptCapabilities?.image ? 'supported' : 'unsupported',
        tools: capabilities?.mcpCapabilities?.http ? 'supported' : 'unsupported',
        actions: 'supported',
        steer: 'unsupported',
        followUp: 'unsupported',
      },
    }
  } finally {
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
  const driver = createPaseoSessionDriver(services, { ...native, provider: 'acp' })
  let handshake: Promise<RuntimeProbe> | undefined
  const probe = () => handshake ??= probeAcp(services, native.env)

  return {
    ...driver,
    probe,
    async openSession(input) {
      const { capabilities } = await probe()
      if (input.tools.length && capabilities.tools !== 'supported') throw new Error('此ACP程序未声明HTTP MCP；当前BOAI产品工具桥不可用')
      if (input.resumeRef && capabilities.resume !== 'supported') throw new Error('此ACP程序不支持续用原会话')
      return driver.openSession({ ...input, ephemeral: capabilities.resume !== 'supported' })
    },
    async submit(input) {
      const { capabilities } = await probe()
      if (input.images.length && capabilities.images !== 'supported') throw new Error('此ACP程序不支持图片输入')
      return driver.submit(input)
    },
  }
}
