/*
 * [OUTPUT]: 核对 Codex 技能与握手，按原轮次登记补充输入，等待回答期间暂停补充。
 * [OUTPUT]: Keep the opt-in one-hour prompt cache alive through idle compaction.
 * [INPUT]: Verified employee identity, current request and provider launch parameters.
 * [OUTPUT]: One ACP submission and its correlated product receipts, without another model call.
 * [POS]: Shared execution path for all native employees.
 * [PROTOCOL]: Update Header and .folder.md when changing the ACP boundary.
 */
import type { RuntimePlugins } from '../../modules/backends/runtime-plugins'
import { preparePlugin } from '../plugins/host'
import { actionSchema, eventSchema } from '../plugins/validation'
import { adapterEntry, type AcpOptions } from '@boai/runtime-plugins/mastra-acp'
import { AcpLiveTopics } from './live-topics'
import { claudeAcpOptions } from '../claude/mastra-acp'
import { inspectCodexSkills, skillIdentity } from '../codex/capability-inventory'
import { codexGatewaySource } from '../codex/gateway-source'
import { mkdir } from 'node:fs/promises'
import { jsonSha256 } from '../../json-digest'
import type { RuntimeEvent, RuntimeServices } from '@boai/runtime-plugin-sdk'
import { employeeEnvironment } from '@boai/shared/cli/employee-environment'
import { claudeProvider } from '@boai/shared/domain/claude-provider'
import { executionPermissionNativeOptions } from '@boai/shared/domain/execution'
import type { EngineContext } from '../../contracts'
import { assertUnchangedProgram } from '../../modules/backends/program'
import { workingDirectoryTarget } from '../../modules/workspaces/working-directory'
import type { NativeConversationInput } from '../native-conversation'
import { nativeToolContent } from '../native-tool-result'
import { projectRuntimeOutput } from '../plugins/output'
import { claudeGatewayEnvironment, claudeLoopbackEnvironment } from '../claude/gateway-source'
import { CLAUDE_PROGRAM_LIMIT } from '../claude/policy'

function builtInOptions(context: EngineContext, input: NativeConversationInput, claude: boolean) {
  const profile = context.runtimeProfile!, directory = context.runtimeDirectory!
  const program = assertUnchangedProgram(profile, CLAUDE_PROGRAM_LIMIT)
  const connection = claude && profile.useExistingLogin ? undefined : context.connection
  const provider = !claude || profile.useExistingLogin ? undefined : claudeProvider(connection, context.agent.modelId)
  if (provider && !context.apiKey) throw new Error('Claude 显式 API 连接缺少凭据')
  const gateway = !claude && connection ? codexGatewaySource(connection, context.agent.modelId, context.apiKey, process.env) : undefined
  const modelId = gateway?.model || provider?.model || context.agent.modelId || undefined
  // Codex reads the macOS proxy setting when its app-server process starts, before ACP opens a session.
  const codexArgs = process.platform === 'darwin' ? ['-c', 'features.respect_system_proxy=true'] : []
  const options = executionPermissionNativeOptions(claude ? 'claude-local' : 'codex-local', context.agent.nativeOptions, context.agent.executionPermission)
  let env = claude ? claudeLoopbackEnvironment(process.env) : { ...process.env, ...gateway?.env }
  if (!claude) {
    const home = profile.useExistingLogin ? process.env.HOME : directory.privateHome
    if (!home) throw new Error('Codex 缺少配置目录')
    const config = {
      ...(gateway ? { model_provider: gateway.providerId, model_providers: { [gateway.providerId]: gateway.config } } : {}),
      ...(modelId ? { model: modelId } : {}), sandbox_mode: options?.codexSandbox, approval_policy: options?.codexApprovalPolicy,
      model_reasoning_effort: options?.effort, developer_instructions: input.instructions,
    }
    env = { ...env, HOME: home, USERPROFILE: home, CODEX_HOME: profile.useExistingLogin ? profile.codexHome ?? process.env.CODEX_HOME ?? home + '/.codex' : home, MODEL_PROVIDER: gateway?.providerId ?? env.MODEL_PROVIDER, DEFAULT_AUTH_REQUEST: undefined, CODEX_CONFIG: JSON.stringify(config) }
  }
  if (claude && context.localAgentCache?.promptCacheTtl === '1h') env.ENABLE_PROMPT_CACHING_1H = '1'
  delete env.CLAUDECODE
  delete env.CLAUDE_CODE_ENTRYPOINT
  if (connection && provider) {
    if (connection.gateway) env = claudeGatewayEnvironment(connection, provider.model, context.apiKey, env, options?.effort)
    else Object.assign(env, { ANTHROPIC_BASE_URL: provider.baseUrl, ANTHROPIC_API_KEY: context.apiKey, ANTHROPIC_AUTH_TOKEN: context.apiKey, ANTHROPIC_MODEL: provider.model })
  }

  const launchEnv = employeeEnvironment(env)
  const checkSkills = !claude && !!context.assertNativeCapabilities
  const cwd = directory.cwd
  const launchOptions: AcpOptions = claude ? claudeAcpOptions({ env: launchEnv, modeId: options?.claudePermissionMode, thinkingOptionId: options?.effort, modelId }) : {
    codex: true,
    codexSkillIdentity: checkSkills ? async (data, signal) => {
      const skills = await inspectCodexSkills(async () => data, { cwd, signal })
      if (!skills.complete) throw new Error('无法核验 Codex 原生技能归属')
      return skillIdentity(skills)
    } : undefined,
    async configure(session, _url, executable) {
      if (session.resumeRef) throw new Error('此 Codex ACP 会话已关闭，请重新打开话题')
      return { command: process.execPath, args: [adapterEntry('@agentclientprotocol/codex-acp')], reference: 'boai-codex-acp:live:',
        session: checkSkills ? { _meta: { boaiSkillCheck: true } } : undefined,
        env: { ...launchEnv, CODEX_PATH: await executable(codexArgs), ELECTRON_RUN_AS_NODE: '1' } }
    },
  }
  return { launchOptions, modelId, connection, signature: [program.hash, options, checkSkills, claude ? launchEnv : profile.codexHome],
    launch: { executable: program.path, runtime: profile.runtime, args: profile.args, ...directory, modelId,
      executionPermission: options?.useNativePermissions ? undefined : context.agent.executionPermission, config: {} } }
}

export async function runEmployeeAcp(context: EngineContext, input: NativeConversationInput, topics: AcpLiveTopics, runtime: string, plugins?: RuntimePlugins) {
  const profile = context.runtimeProfile, directory = context.runtimeDirectory
  if (!profile || !directory) throw new Error('本机 Agent 缺少启动配置或工作目录')
  const claude = runtime === 'claude'
  const kind = runtime.startsWith('plugin-') ? 'runtime-plugin' : claude ? 'claude' : 'codex'
  if (context.workingDirectory) await workingDirectoryTarget(directory.cwd)
  else await mkdir(directory.cwd, { recursive: true, mode: 0o700 })
  await mkdir(directory.privateHome, { recursive: true, mode: 0o700 })
  if (kind === 'runtime-plugin' && !plugins) throw new Error('缺少运行时插件目录')
  const plugin = kind === 'runtime-plugin' ? await preparePlugin(plugins!, profile, directory, context) : undefined
  const { launch, launchOptions, connection, modelId, signature: identity } = plugin
    ? { launch: plugin.launch, launchOptions: plugin.options, connection: context.connection, modelId: plugin.source?.modelId, signature: undefined }
    : builtInOptions(context, input, claude)
  const secret = connection?.gateway?.auth === 'key' ? plugin?.source?.apiKey ?? context.apiKey : ''
  const redact = (text: string) => secret ? text.replaceAll(secret, '[redacted]') : text
  function clean<T>(value: T): T {
    if (!secret) return value
    if (typeof value === 'string') return redact(value) as T
    if (Array.isArray(value)) return value.map(clean) as T
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [redact(key), clean(item)])) as T
    return value
  }
  const controller = new AbortController()
  const signal = AbortSignal.any([context.signal, controller.signal])
  let sessionId: string, nativeTurnId: string | undefined
  let unregister: (() => void) | undefined
  let pendingInputs = 0
  const update = async (event: RuntimeEvent) => {
    if (event.type === 'input.accepted') {
      if (event.requestId !== context.runId || !sessionId) throw new Error('ACP 输入回执与本轮不匹配')
      const turnId = nativeTurnId ?? event.requestId
      await input.onSubmitted(sessionId, turnId)
      await context.onNativeExecution?.({ sessionId, turnId, inputAccepted: true })
    } else if (event.type === 'action.resumed') await context.onNativeActionSubmitted?.(event.actionId)
    else await projectRuntimeOutput(context, event)
  }
  const services: RuntimeServices = {
    launch,
    signal,
    emit: event => update(plugin ? eventSchema.parse(clean(event)) : clean(event)),
    async tool(name, args, callId) {
      signal.throwIfAborted()
      const tool = input.tools.find(candidate => candidate.name === name)
      if (!tool) throw new Error('该工具不在当前员工的执行授权内')
      try {
        const result = await tool.execute(clean(args), callId)
        return { content: nativeToolContent(tool, result) }
      } catch (error) {
        signal.throwIfAborted()
        return { isError: true, content: [{ type: 'text', text: error instanceof Error ? error.message : '员工工具失败' }] }
      }
    },
    async action(request) {
      signal.throwIfAborted()
      if (request.kind === 'approval' && launch.executionPermission === 'read-only') return {}
      if (!context.requestNativeAction) throw new Error('当前执行未接入原生交互')
      const action = { ...(plugin ? actionSchema.parse(clean(request)) : request), method: kind }
      if (!unregister || request.kind !== 'input') return context.requestNativeAction(action, signal)
      try {
        if (++pendingInputs === 1) await context.onNativeExecution?.({ canSteer: false })
        return await context.requestNativeAction(action, signal)
      } finally {
        if (--pendingInputs === 0 && !signal.aborted) await context.onNativeExecution?.({ canSteer: true })
      }
    },
  }
  try {
    const tools = !plugin || plugin.capabilities?.tools === 'supported'
    if (plugin && !plugin.pi && input.images.length) throw new Error('此ACP程序不支持图片输入')
    const instructions = tools ? input.instructions : (input.nativeInstructions ?? input.instructions) +
      '\nBOAI product tools are unavailable. Use native tools for native work and explain unavailable product actions.'
    const sessionInput = { resumeRef: !plugin || plugin.capabilities?.resume === 'supported' ? input.threadId : undefined,
      ephemeral: input.ephemeral, instructions,
      tools: tools ? input.tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) : [] }
    const signature = plugin ? '' : jsonSha256([identity, launch, connection?.id, connection?.revision, profile.useExistingLogin,
      context.apiKey ? jsonSha256(context.apiKey) : undefined, context.agent.executionPermission, instructions, sessionInput.tools])
    return await topics.use({
      employeeId: context.agent.id, conversationId: context.conversation?.id, runtime, signature,
      options: launchOptions, input: sessionInput, retain: !plugin && !input.ephemeral,
      extendedCache: context.localAgentCache?.promptCacheTtl === '1h',
    }, { services, abort: reason => { controller.abort(reason); input.cancelProducts?.() } }, async opened => {
      if (kind === 'codex' && context.assertNativeCapabilities) {
        if (!opened.readSkills) throw new Error('缺少 Codex 原生技能归属清单')
        const skills = await inspectCodexSkills(opened.readSkills, { cwd: directory.cwd, signal })
        skills.complete &&= skillIdentity(skills) === opened.initialSkills
        // No read-only proof of all active MCP sources. Do not start a discovery manager.
        await context.assertNativeCapabilities({ owner: 'codex-local', skills, sources: { complete: false, items: [] } })
      }
      sessionId = opened.sessionId
      await input.onSession(sessionId, { resumeRef: opened.resumeRef ?? null })
      await context.onNativeExecution?.({ sessionId, ...(modelId ? { selectedModelId: modelId } : {}),
        ...(connection?.gateway && modelId ? { modelSource: { mode: 'boai-connection', connectionId: connection.id, connectionRevision: connection.revision ?? 1, protocol: plugin?.source?.protocol ?? (claude ? 'messages' : 'responses'), selectedModelId: modelId } } : {}) })

      signal.throwIfAborted()
      const answer = await opened.submit({ requestId: context.runId, text: input.prompt, images: input.images }, async () => {
        signal.throwIfAborted()
        await context.onNativeExecution?.({ sessionId, sessionInputSubmitted: true })
      }, kind === 'codex' && context.onReplyPreview ? text => context.onReplyPreview?.(redact(text)) : undefined,
      async (turnId, send, userAgent) => {
        signal.throwIfAborted()
        nativeTurnId = turnId
        const version = userAgent?.match(/^(?:boai_agent|Codex Desktop|codex_cli_rs|codex-cli|codex|codex-acp)[ /](\d+\.\d+\.\d+(?:[-+][\w.-]+)?)/i)?.[1]
        if (version) await context.onNativeProgram?.({ name: 'Codex', version, protocolVersion: 2, checkedAt: new Date().toISOString() })
        signal.throwIfAborted()
        if (!input.ephemeral) unregister = context.registerNativeSteering?.(send)
        await context.onNativeExecution?.({ turnId, canSteer: !!unregister })
      })
      if (kind === 'codex' && answer.contextWindowTokens) await context.onNativeExecution?.({ contextWindowTokens: answer.contextWindowTokens })
      const text = redact(answer.text)
      await context.onDelta(text)
      if (!input.ephemeral && context.localAgentCache?.promptCacheTtl === '1h' && context.localAgentCache.compactBeforeExpiry) {
        const { resumeRef } = opened
        const compact = plugin?.compact
        if (claude) context.idleCompaction?.schedule(context.agent.id, context.conversation.id, opened.compactableUsage(), opened.compact)
        if (compact && resumeRef) context.idleCompaction?.schedule(context.agent.id, context.conversation.id, opened.compactableUsage(), signal => compact(resumeRef, signal))
      }
      return { text }
    })
  } catch (error) {
    controller.abort(error)
    input.cancelProducts?.()
    // The ACP JSON-RPC envelope may hide a 401 behind 'Internal error'.
    // Report the error class only, never raw provider details or headers.
    if (kind === 'codex' && error && typeof error === 'object' && 'data' in error &&
      (error.data as { codexErrorInfo?: unknown } | undefined)?.codexErrorInfo === 'unauthorized') {
      throw new Error('Codex 认证失败（401），请检查所选连接或本机登录')
    }
    if (secret && error instanceof Error && error.message.includes(secret)) throw new Error(redact(error.message))
    throw error
  } finally {
    unregister?.()
    plugin?.release()
  }
}
