/*
 * [INPUT]: Installed declarations, a verified executable and optional model source.
 * [OUTPUT]: Scoped launch options for the same Mastra ACP path as Codex and Claude.
 * [POS]: No dynamic module loading. Only bundled providers receive model credentials.
 * [PROTOCOL]: Update Header and .folder.md with launch policy changes.
 */
import { mkdir } from 'node:fs/promises'
import { employeeEnvironment } from '@boai/shared/cli/employee-environment'
import type { LaunchProfile } from '@boai/shared/domain'
import { pluginGatewayProvider } from '@boai/shared/domain/plugin-model-source'
import { gatewayApiKey } from '@boai/shared/domain/model-gateway'
import { probePi, piAcpOptions } from '@boai/runtime-plugins/pi'
import { opencodeAcpOptions } from '@boai/runtime-plugins/opencode'
import { probeAcp, standardAcpOptions } from '@boai/runtime-plugins/acp'
import { openAcpSession } from '@boai/runtime-plugins/mastra-acp'
import type { RuntimeLaunch, RuntimeModelSource } from '@boai/runtime-plugin-sdk'
import { listModelCatalog } from '../mastra/model-catalog'
import type { EngineContext } from '../../contracts'
import { RuntimePlugins, runtimeBundleRoot } from '../../modules/backends/runtime-plugins'
import { inspectProgram } from '../../modules/backends/program'
import { assertNativeProcessGuard } from '../native-process-guard'
import { launchSchema, runtimeModelSourceSchema } from './validation'

type Directory = { cwd: string; privateHome: string }
type Lease = Awaited<ReturnType<RuntimePlugins['acquire']>>
type Maintenance = { reference: string; source?: RuntimeModelSource; modelId?: string; effort?: string }

async function modelSource(context: EngineContext, lease: Lease) {
  if (!context.connection) return
  const resolved = pluginGatewayProvider(context.connection, context.agent.modelId)
  if (!lease.bundled || !lease.contribution.modelSource?.protocols.includes(resolved.protocol)) throw new Error('当前固定插件包未声明所选外部模型协议')
  const apiKey = gatewayApiKey(context.connection, context.apiKey)
  let entry = context.modelCatalog?.models.find(value => value.id === resolved.modelId)
  if (!entry) {
    try { entry = (await listModelCatalog(resolved.baseUrl, apiKey, context.signal)).models.find(value => value.id === resolved.modelId) }
    catch { context.signal.throwIfAborted() }
  }
  return runtimeModelSourceSchema.parse({ ...resolved, apiKey, ...(entry ? { model: { name: entry.name, reasoning: entry.reasoning, reasoningLevels: entry.reasoningLevels, contextWindow: entry.contextWindow, maxOutputTokens: entry.maxOutputTokens, input: entry.modalities?.input } } : {}) })
}

async function binding(plugins: RuntimePlugins, profile: LaunchProfile, directory: Directory, context?: EngineContext, job?: Maintenance) {
  if (!profile.runtimePlugin) throw new Error('缺少运行时插件绑定')
  const file = inspectProgram(profile.executable)
  const lease = await plugins.acquire(profile.runtimePlugin)
  try {
    if (!lease.bundled && lease.contribution.driver.kind !== 'builtin') throw new Error('第三方员工插件须声明内置 ACP 驱动并提供 ACP 启动程序')
    const pi = lease.bundled && lease.manifest.id === 'boai.runtime.pi'
    const opencode = lease.bundled && lease.manifest.id === 'boai.runtime.opencode'
    if (job && !pi) throw new Error('此插件不支持缓存维护')
    const launch: RuntimeLaunch = launchSchema.parse({ executable: file.path, runtime: profile.runtime,
      args: lease.contribution.launch?.args ?? [], ...directory, executionPermission: context?.agent.executionPermission,
      modelId: context?.agent.modelId ?? job?.modelId, effort: context?.agent.nativeOptions?.effort ?? job?.effort, config: lease.config })
    if (!context) {
      if (!job) await mkdir(directory.cwd, { recursive: true, mode: 0o700 })
      await mkdir(directory.privateHome, { recursive: true, mode: 0o700 })
    }
    const env = { ...process.env, BOAI_RUNTIME_PLUGIN_BUNDLE: runtimeBundleRoot() } as NodeJS.ProcessEnv
    delete env.NODE_CHANNEL_FD
    delete env.NODE_CHANNEL_SERIALIZATION_MODE
    delete env.ELECTRON_RUN_AS_NODE
    if (!profile.useExistingLogin) env.HOME = env.USERPROFILE = directory.privateHome
    if (pi && (job || context?.localAgentCache?.promptCacheTtl === '1h')) env.PI_CACHE_RETENTION = 'long'
    env.NO_PROXY = env.no_proxy = [...new Set([...(env.NO_PROXY ?? '').split(','), ...(env.no_proxy ?? '').split(','), '127.0.0.1', 'localhost', '::1'])].filter(Boolean).join(',')
    const guard = await assertNativeProcessGuard()
    const source = context ? await modelSource(context, lease) : job?.source
    const cli = await context?.acquireCliEnvironment?.()
    return { launch, guard, env: employeeEnvironment(env, cli?.env), source, pi, opencode,
      release() { cli?.release(); lease.release() } }
  } catch (error) { lease.release(); throw error }
}

export async function probePlugin(plugins: RuntimePlugins, profile: LaunchProfile, directory: Directory, signal: AbortSignal) {
  const scope = await binding(plugins, profile, directory)
  try {
    const timeout = AbortSignal.any([signal, AbortSignal.timeout(60_000)])
    const { launch, env, guard } = scope
    const probe = scope.pi ? await probePi(launch, timeout, env, guard) : await probeAcp({ launch, signal: timeout }, env, guard)
    return { verified: { ...probe, ...(scope.opencode ? { modelSource: { protocols: ['chat','responses','messages'] as RuntimeModelSource['protocol'][] } } : {}), checkedAt: new Date().toISOString() } }
  } finally { scope.release() }
}

async function compactPi(plugins: RuntimePlugins, profile: LaunchProfile, directory: Directory, job: Maintenance, signal: AbortSignal) {
  const scope = await binding(plugins, profile, directory, undefined, job)
  try {
    const { launch, env, source, guard } = scope
    const session = await openAcpSession({ launch, signal, emit() {}, async action() { return {} }, async tool() { throw new Error('维护期间不能调用工具') } },
      { ...piAcpOptions(launch, env, source), guard }, { instructions: '', tools: [], resumeRef: job.reference })
    try {
      if (session.resumeRef !== job.reference) throw new Error('Pi 缓存维护无法核对原会话')
      await session.compact(signal)
    } finally { await session.closeSession() }
  } finally { scope.release() }
}

export async function preparePlugin(plugins: RuntimePlugins, profile: LaunchProfile, directory: Directory, context: EngineContext) {
  const scope = await binding(plugins, profile, directory, context)
  try {
    const { launch, env, guard, source, pi, opencode } = scope
    const capabilities = profile.verified?.capabilities
    if (!capabilities) throw new Error('本机程序缺少已验证能力，请重新测试连接')
    const options = pi ? piAcpOptions(launch, env, source) : opencode ? opencodeAcpOptions(launch, env, source) : standardAcpOptions(launch, env)
    return { pi, launch, options: { ...options, guard }, source, capabilities, release: scope.release,
      compact: pi ? (reference: string, signal: AbortSignal) => compactPi(plugins, profile, directory,
        { reference, source, modelId: launch.modelId, effort: launch.effort }, signal) : undefined }
  } catch (error) { scope.release(); throw error }
}
