/*
 * [INPUT]: Verified Pi 0.85.1+ launch, employee tools and an optional private Pi 1.3.0 source.
 * [OUTPUT]: Native version probe, scoped tool registration and Mastra ACP sessions.
 * [POS]: Bundled Pi Runtime API v2 provider. Pi retains its own model, tool loop and memory.
 * [PROTOCOL]: Update src/.folder.md and verify against the pinned Pi ACP APIs on version changes.
 */
import { mkdir } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import type { RuntimeProbe, RuntimeProvider, RuntimeServices } from '@boai/runtime-plugin-sdk'
import { piSessionPrefix, savedPiSession } from './pi-session'
import { launchNative, probePiState } from './transport'
import { piNativeSourceIdentity } from './native-source'
import { piGatewaySource } from './gateway-source'
import { adapterEntry, createMastraAcpDriver } from './mastra-acp'

export const runtimeApiVersion = 2

async function probePi(services: RuntimeServices): Promise<RuntimeProbe> {
  services.signal.throwIfAborted()
  const child = launchNative(services.launch, ['--version'])
  let version = ''
  child.stdout.on('data', value => { if (version.length < 1000) version += value.toString() })
  child.stderr.resume()
  await new Promise<void>((resolveExit, reject) => {
    child.once('error', reject)
    child.once('close', code => code === 0 ? resolveExit() : reject(new Error('Pi版本读取失败')))
  })
  version = version.trim()
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Pi未返回有效版本')
  const [major, minor, patch] = version.split('.').map(Number)
  if (major === 0 && (minor < 85 || minor === 85 && patch < 1)) throw new Error('Pi插件需要0.85.1或更新版本的agent_settled事件')
  if (services.modelSource && version !== '1.3.0') throw new Error('明确网关来源需要已核对的Pi 1.3.0')
  await probePiState(services.launch, services.signal)
  return { name: 'Pi', version, protocolVersion: 1,
    ...(version === '1.3.0' ? { modelSource: { protocols: ['chat', 'responses', 'messages'] as ('chat' | 'responses' | 'messages')[] } } : {}),
    capabilities: { chat: 'supported', resume: 'supported', images: 'unsupported', tools: 'supported', actions: 'supported', steer: 'unsupported', followUp: 'unsupported' } }
}

export function createRuntime(services: RuntimeServices): RuntimeProvider {
  const { launch, modelSource } = services
  const gateway = modelSource && piGatewaySource(modelSource)
  const driver = createMastraAcpDriver(services, { async configure(input, toolUrl, executable) {
    const bundle = process.env.BOAI_RUNTIME_PLUGIN_BUNDLE || dirname(resolve(process.argv[1]))
    const extension = join(bundle, 'pi-employee-tools.mjs').replace(/app\.asar(?=[/\\])/, 'app.asar.unpacked')
    const sessions = join(launch.privateHome, 'sessions')
    await mkdir(sessions, { recursive: true, mode: 0o700 })
    const saved = input.resumeRef ? await savedPiSession(sessions, input.resumeRef) : undefined
    const args = ['--session-dir', sessions, '--extension', extension]
    if (saved) args.push('--session', saved.path)
    if (gateway && modelSource) args.push('--provider', gateway.providerId, '--model', modelSource.modelId)
    else if (launch.modelId) args.push('--model', launch.modelId)
    return { command: process.execPath, args: [adapterEntry('pi-acp')], reference: process.env.PI_CACHE_RETENTION === 'long' ? piSessionPrefix : undefined, expectedSession: saved?.id, prefixInstructions: true, session: { mcpServers: [] },
      env: { ...(gateway?.env ?? process.env), ELECTRON_RUN_AS_NODE: '1', PI_ACP_PI_COMMAND: await executable(args),
        BOAI_PI_EMPLOYEE_TOOLS: toolUrl, BOAI_PI_EMPLOYEE_SOURCE: gateway && JSON.stringify({ providerId: gateway.providerId, configuration: gateway.configuration }) } }
  } })
  return { ...driver,
    async compactSession() { await driver.compact(services.signal) },
    async submit(input) { const result = await driver.submit(input); return { ...result, compactableUsage: driver.compactableUsage() } },
    probe: () => probePi(services),
    async inspectSource() { return { fingerprint: await piNativeSourceIdentity(launch) } },
    async openSession(input) { return { ...await driver.openSession(input), ...(modelSource ? { modelSource: { protocol: modelSource.protocol, modelId: modelSource.modelId } } : {}) } },
  }
}
