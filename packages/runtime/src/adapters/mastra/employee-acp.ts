/* Verified local employees share the same Mastra ACP session and BOAI event projection. */
import { adapterEntry, type AcpDriverOptions } from '@boai/runtime-plugins/mastra-acp'
import { AcpLiveTopics } from './live-topics'
import { claudeAcpOptions } from '../claude/mastra-acp'
import { codexGatewaySource } from '../codex/gateway-source'
import { assertCodexNativeSource, prepareCodexNativeSource } from '../codex/native-source'
import { mkdir } from 'node:fs/promises'
import { jsonSha256 } from '../../json-digest'
import type { RuntimeEvent, RuntimeServices } from '@boai/runtime-plugin-sdk'
import { employeeEnvironment } from '@boai/shared/cli/employee-environment'
import { assertClaudeGatewayVersion, claudeProvider } from '@boai/shared/domain/claude-provider'
import { executionPermissionNativeOptions } from '@boai/shared/domain/execution'
import type { EngineContext } from '../../contracts'
import { inspectProgram } from '../../modules/backends/program'
import { workingDirectoryTarget } from '../../modules/workspaces/working-directory'
import type { NativeConversationInput } from '../native-conversation'
import { nativeToolContent } from '../native-tool-result'
import { projectRuntimeOutput } from '../plugins/output'
import { claudeGatewayEnvironment, claudeLoopbackEnvironment } from '../claude/gateway-source'
import { assertClaudeNativeSource } from '../claude/native-source'
import { CLAUDE_PROGRAM_LIMIT } from '../claude/policy'

export async function runEmployeeAcp(context: EngineContext, input: NativeConversationInput, topics: AcpLiveTopics, kind: 'claude' | 'codex') {
  const claude = kind === 'claude'
  const checkSource = claude ? assertClaudeNativeSource : assertCodexNativeSource
  const profile = context.runtimeProfile, directory = context.runtimeDirectory
  if (!profile?.verified || !directory) throw new Error('请先核对本机 Agent 程序')
  const program = inspectProgram(profile.executable, CLAUDE_PROGRAM_LIMIT, 'unchanged')
  if (program.path !== profile.executable || program.hash !== profile.executableHash) throw new Error('员工程序已变化，请重新测试连接')

  const connection = claude && profile.useExistingLogin ? undefined : context.connection
  const provider = !claude || profile.useExistingLogin ? undefined : claudeProvider(connection, context.agent.modelId)
  if (provider && !context.apiKey) throw new Error('Claude 显式 API 连接缺少凭据')
  if (claude) assertClaudeGatewayVersion(connection, profile.verified.version)
  const gateway = !claude && connection ? codexGatewaySource(connection, context.agent.modelId, context.apiKey, process.env) : undefined
  const modelId = gateway?.model || provider?.model || context.agent.modelId || undefined
  // Codex reads the macOS proxy setting when its app-server process starts, before ACP opens a session.
  const codexArgs = process.platform === 'darwin' ? ['-c', 'features.respect_system_proxy=true'] : []
  const options = executionPermissionNativeOptions(kind + '-local', context.agent.nativeOptions, context.agent.executionPermission)
  if (context.workingDirectory) await workingDirectoryTarget(directory.cwd)
  else await mkdir(directory.cwd, { recursive: true, mode: 0o700 })
  await mkdir(directory.privateHome, { recursive: true, mode: 0o700 })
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

  const controller = new AbortController()
  const signal = AbortSignal.any([context.signal, controller.signal])
  let sessionId: string
  let updates = Promise.resolve()
  const update = async (event: RuntimeEvent) => {
    if (event.type === 'input.accepted') {
      if (event.requestId !== context.runId || !sessionId) throw new Error('ACP 输入回执与本轮不匹配')
      await input.onSubmitted(sessionId, event.requestId)
      await context.onNativeExecution?.({ sessionId, turnId: event.requestId, inputAccepted: true })
    } else if (event.type === 'action.resumed') await context.onNativeActionSubmitted?.(event.actionId)
    else await projectRuntimeOutput(context, event)
  }
  const services: RuntimeServices = {
    launch: { executable: program.path, runtime: profile.runtime, args: profile.args, ...directory, modelId, config: {} },
    signal,
    emit(event) {
      updates = updates.then(() => update(event))
      void updates.catch(error => controller.abort(error))
    },
    async tool(name, args, callId) {
      signal.throwIfAborted()
      const tool = input.tools.find(candidate => candidate.name === name)
      if (!tool) throw new Error('该工具不在当前员工的执行授权内')
      try {
        const result = await tool.execute(args, callId)
        return { content: nativeToolContent(tool, result) }
      } catch (error) {
        signal.throwIfAborted()
        return { isError: true, content: [{ type: 'text', text: error instanceof Error ? error.message : '员工工具失败' }] }
      }
    },
    async action(request) {
      signal.throwIfAborted()
      if (request.kind === 'approval' && context.agent.executionPermission === 'read-only') return {}
      if (!context.requestNativeAction) throw new Error('当前执行未接入原生交互')
      return context.requestNativeAction({ ...request, method: kind }, signal)
    },
  }
  const preparation = !claude ? await prepareCodexNativeSource(context) : undefined
  try {
    const launchEnv = employeeEnvironment(env)
    const launchOptions: AcpDriverOptions = claude ? claudeAcpOptions({ env: launchEnv, modeId: options?.claudePermissionMode, thinkingOptionId: options?.effort, modelId }) : {
      async configure(session, _url, executable) {
        if (session.resumeRef) throw new Error('此 Codex ACP 会话已关闭，请重新打开话题')
        return { command: process.execPath, args: [adapterEntry('@agentclientprotocol/codex-acp')], reference: 'boai-codex-acp:live:',
          env: { ...launchEnv, CODEX_PATH: await executable(codexArgs), ELECTRON_RUN_AS_NODE: '1' } }
      },
    }
    const sessionInput = { resumeRef: input.threadId, ephemeral: input.ephemeral, instructions: input.instructions,
      tools: input.tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) }
    const signature = jsonSha256([program.hash, services.launch, [context.connection?.id, context.connection?.revision, options, modelId, profile.useExistingLogin, claude ? launchEnv : profile.codexHome, context.apiKey ? jsonSha256(context.apiKey) : undefined],
      context.agent.executionPermission, context.nativeSourceFingerprint, sessionInput.instructions, sessionInput.tools])
    await checkSource(context)
    return await topics.use({
      employeeId: context.agent.id, conversationId: context.conversation?.id, signature,
      options: launchOptions, input: sessionInput, retain: !!topics && !input.ephemeral,
    }, { services, abort: reason => { controller.abort(reason); input.cancelProducts?.() } }, async (driver, opened) => {
      sessionId = opened.sessionId
      const preparedSourceFingerprint = await preparation?.verify(!input.threadId && (options?.codexSandbox === 'danger-full-access' || options?.codexSandbox === 'workspace-write'))
      if (preparedSourceFingerprint) context = { ...context, nativeSourceFingerprint: preparedSourceFingerprint }
      await input.onSession(sessionId, { preparedSourceFingerprint, resumeRef: opened.resumeRef ?? null })
      await context.onNativeExecution?.({ sessionId, ...(modelId ? { selectedModelId: modelId } : {}),
        ...(connection?.gateway && modelId ? { modelSource: { mode: 'boai-connection', connectionId: connection.id, connectionRevision: connection.revision ?? 1, protocol: claude ? 'messages' : 'responses', selectedModelId: modelId } } : {}) })
      await checkSource(context)
      signal.throwIfAborted()
      const answer = await driver.submit({ requestId: context.runId, text: input.prompt, images: input.images }, async () => {
        signal.throwIfAborted()
        await context.onNativeExecution?.({ sessionId, sessionInputSubmitted: true })
      })
      await updates
      if (answer.reportedModelId) await context.onNativeExecution?.({ modelId: answer.reportedModelId, modelIdSource: 'native-init' })
      await context.onDelta(answer.text)
      if (claude && !input.ephemeral && context.localAgentCache?.promptCacheTtl === '1h' && context.localAgentCache.compactBeforeExpiry) {
        context.idleCompaction?.schedule(context.agent.id, context.conversation.id, driver.compactableUsage(), signal => driver.compact(signal))
      }
      return answer
    })
  } catch (error) {
    controller.abort(error)
    input.cancelProducts?.()
    throw error
  } finally {
    preparation?.dispose()
    await updates
  }
}
