/*
 * [INPUT]: Verified Pi 0.85.1+ launch, employee tools and an optional private Pi 1.3.0 source.
 * [OUTPUT]: Native version probe, scoped tool registration and Paseo-owned sessions.
 * [POS]: Bundled Pi Runtime API v2 provider. Pi retains its own model, tool loop and memory.
 * [PROTOCOL]: Update src/.folder.md and verify against the pinned Pi/Paseo APIs on version changes.
 */
import { mkdir } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import type { RuntimeProbe, RuntimeProvider, RuntimeServices } from '@boai/runtime-plugin-sdk'
import { launchNative, probePiState } from './transport'
import { toolServer } from './tool-server'
import { piNativeSourceIdentity } from './native-source'
import { piGatewaySource } from './gateway-source'
import { createPaseoSessionDriver, defaultPermissionResponse, isPaseoSessionReference, type PaseoSessionOptions } from './paseo'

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
    capabilities: { chat: 'supported', resume: 'supported', images: 'supported', tools: 'supported', actions: 'supported', steer: 'supported', followUp: 'supported' } }
}

const answerPi: NonNullable<PaseoSessionOptions['permissionResponse']> = async (permission, services) => {
  const method = permission.metadata?.extensionUiMethod
  if (method !== 'select' && method !== 'confirm' && method !== 'input' && method !== 'editor') {
    return defaultPermissionResponse(permission, services)
  }
  const item = Array.isArray(permission.input?.questions) ? permission.input.questions[0] : undefined
  const title = permission.title || permission.name
  const options = method === 'confirm' ? [{ id: 'yes', label: '允许' }, { id: 'no', label: '拒绝' }] :
    method === 'select' && Array.isArray(item?.options) ? item.options.map((option: {label: string}, index: number) => ({ id: String(index), label: option.label })) : []
  const reply = await services.action({ id: permission.id, kind: options.length ? 'approval' : 'input', title,
    detail: item?.question ?? title, options, ...(options.length ? {} : { questions: [{ id: permission.id, question: title }] }) })
  const selected = options.find((option: { id: string }) => option.id === reply.option)
  const answer = method === 'confirm' ? selected?.id === 'yes' ? 'Yes' : 'No' : selected?.label ?? reply.answers?.[permission.id]?.[0]
  return answer === undefined ? { behavior: 'deny' } : { behavior: 'allow', updatedInput: { answers: { [permission.id]: answer } } }
}

export function createRuntime(services: RuntimeServices): RuntimeProvider {
  const { launch, modelSource: source } = services
  const gateway = source ? piGatewaySource(source) : undefined
  const sessions = join(launch.privateHome, 'sessions')
  const bundle = process.env.BOAI_RUNTIME_PLUGIN_BUNDLE || dirname(resolve(process.argv[1]))
  const extension = resolve(bundle, '../paseo-host/session-context/pi-employee-tools.mjs').replace(/app\.asar(?=[/\\])/, 'app.asar.unpacked')
  // The command stays stable across runs. The current lease supplies its own source and tool endpoint.
  const env: NodeJS.ProcessEnv = {
    ...(gateway?.env ?? process.env), BOAI_PI_EMPLOYEE_TOOLS: undefined,
    BOAI_PI_EMPLOYEE_SOURCE: gateway && JSON.stringify({ providerId: gateway.providerId, configuration: gateway.configuration }),
  }
  const driver = createPaseoSessionDriver({ ...services, launch: { ...launch, args: [...launch.args, '--session-dir', sessions, '--extension', extension] } }, {
    provider: 'pi', env,
    ...(source && gateway ? { modelId: gateway.providerId + '/' + source.modelId,
      modelSource: { protocol: source.protocol, modelId: source.modelId }, piGateway: { providerId: gateway.providerId, modelId: source.modelId, baseUrl: gateway.baseUrl } } : {}),
    permissionResponse: answerPi,
  })
  let bridge: Awaited<ReturnType<typeof toolServer>> | undefined

  async function closeSession() {
    try { await driver.closeSession() }
    finally {
      try { await bridge?.close() } finally { bridge = undefined; delete env.BOAI_PI_EMPLOYEE_TOOLS }
    }
  }
  return {
    ...driver, probe: () => probePi(services), closeSession,
    async inspectSource() { return { fingerprint: await piNativeSourceIdentity(launch) } },
    async openSession(input) {
      const previous = input.resumeRef
      if (previous && !isPaseoSessionReference(previous)) {
        const path = relative(sessions, previous)
        if (!isAbsolute(previous) || path.startsWith('..') || isAbsolute(path)) throw new Error('Pi续用引用不属于当前员工会话')
      }
      await mkdir(sessions, { recursive: true, mode: 0o700 })
      try {
        if (input.tools.length) bridge = await toolServer(services, input.tools)
        env.BOAI_PI_EMPLOYEE_TOOLS = bridge?.url
        return await driver.openSession({ ...input, tools: [] })
      } catch (error) { await closeSession(); throw error }
    },
  }
}
