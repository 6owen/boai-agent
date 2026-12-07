/*
 * [OUTPUT]: Mastra ACP and existing Paseo topics share the same employee run receipts.
 * [OUTPUT]: Paseo session delivery and native acceptance are distinct receipts for the same run.
 * [OUTPUT]: Unchanged verified Claude executables reuse the digest checked during runtime binding.
 * [INPUT]: Verified Claude launch, employee permissions, scoped tools and topic.
 * [OUTPUT]: One submitted turn, its scoped tools and receipts, and the durable reference to a reusable Paseo Claude session.
 * [POS]: Normal Claude employee conversation. The daemon owns the CLI and turn lifecycle.
 */
import { mkdir } from 'node:fs/promises'
import type { PaseoSessionOptions } from '@boai/runtime-plugins/paseo'
import { jsonSha256 } from '../../json-digest'
import { ClaudeLiveTopics } from './live-topics'
import { isMastraClaudeReference } from './mastra-acp'
import type { RuntimeEvent, RuntimeServices } from '@boai/runtime-plugin-sdk'
import { employeeEnvironment } from '@boai/shared/cli/employee-environment'
import { assertClaudeGatewayVersion, claudeProvider } from '@boai/shared/domain/claude-provider'
import { executionPermissionNativeOptions } from '@boai/shared/domain/execution'
import type { EngineContext } from '../../contracts'
import { inspectProgram } from '../../modules/backends/program'
import { runtimeBundleRoot } from '../../modules/backends/runtime-plugins'
import { workingDirectoryTarget } from '../../modules/workspaces/working-directory'
import type { NativeConversationInput } from '../native-conversation'
import { nativeToolContent } from '../native-tool-result'
import { projectRuntimeOutput } from '../plugins/output'
import { claudeGatewayEnvironment, claudeLoopbackEnvironment } from './gateway-source'
import { assertClaudeNativeSource } from './native-source'
import { CLAUDE_PROGRAM_LIMIT } from './policy'

export async function runPaseoClaudeConversation(context: EngineContext, input: NativeConversationInput, topics?: ClaudeLiveTopics) {
  const profile = context.runtimeProfile, directory = context.runtimeDirectory
  if (!profile?.verified || !directory) throw new Error('请先核对本机 Claude 程序')
  const program = inspectProgram(profile.executable, CLAUDE_PROGRAM_LIMIT, 'unchanged')
  if (program.path !== profile.executable || program.hash !== profile.executableHash) throw new Error('Claude 程序已变化，请重新测试连接')

  const connection = profile.useExistingLogin ? undefined : context.connection
  const provider = profile.useExistingLogin ? undefined : claudeProvider(connection, context.agent.modelId)
  if (provider && !context.apiKey) throw new Error('Claude 显式 API 连接缺少凭据')
  assertClaudeGatewayVersion(connection, profile.verified.version)
  const modelId = provider?.model || context.agent.modelId || undefined
  const options = executionPermissionNativeOptions('claude-local', context.agent.nativeOptions, context.agent.executionPermission)
  if (context.workingDirectory) await workingDirectoryTarget(directory.cwd)
  else await mkdir(directory.cwd, { recursive: true, mode: 0o700 })
  await mkdir(directory.privateHome, { recursive: true, mode: 0o700 })
  let env = claudeLoopbackEnvironment(process.env)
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
      if (event.requestId !== context.runId || !sessionId) throw new Error('Claude 输入回执与本轮不匹配')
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
      return context.requestNativeAction({ ...request, method: 'claude' }, signal)
    },
  }
  const mastra = isMastraClaudeReference(input.threadId) || (!input.threadId && process.env.BOAI_CLAUDE_DRIVER !== 'paseo'
    && profile.useExistingLogin && !input.ephemeral && !profile.args.length && !profile.runtime)
  // On ACP, product tools are scoped by the MCP bridge at call time, including on a warm session.
  const cli = mastra ? undefined : await context.acquireCliEnvironment?.()
  try {
    const launchOptions: PaseoSessionOptions = {
      provider: 'claude', bundleRoot: runtimeBundleRoot(), env: employeeEnvironment(env, cli?.env),
      modeId: options?.claudePermissionMode, useNativePermissions: options?.useNativePermissions, thinkingOptionId: options?.effort, modelId,
    }
    const sessionInput = { resumeRef: input.threadId, ephemeral: input.ephemeral, instructions: input.instructions,
      tools: input.tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) }
    const signature = jsonSha256([program.hash, services.launch, { ...launchOptions, env: employeeEnvironment(env) },
      context.agent.executionPermission, context.nativeSourceFingerprint, sessionInput.instructions, sessionInput.tools])
    await assertClaudeNativeSource(context)
    return await (topics ?? new ClaudeLiveTopics()).use({
      mastra,
      employeeId: context.agent.id, conversationId: context.conversation?.id, signature,
      options: launchOptions, input: sessionInput, retain: !!topics && !input.ephemeral,
    }, { services, abort: reason => { controller.abort(reason); input.cancelProducts?.() } }, async (driver, opened) => {
      sessionId = opened.sessionId
      await input.onSession(sessionId, { resumeRef: opened.resumeRef ?? null })
      await context.onNativeExecution?.({ sessionId, ...(modelId ? { selectedModelId: modelId } : {}),
        ...(connection?.gateway && modelId ? { modelSource: { mode: 'boai-connection', connectionId: connection.id, connectionRevision: connection.revision ?? 1, protocol: 'messages', selectedModelId: modelId } } : {}) })
      await assertClaudeNativeSource(context)
      signal.throwIfAborted()
      const answer = await driver.submit({ requestId: context.runId, text: input.prompt, images: input.images }, async () => {
        signal.throwIfAborted()
        await context.onNativeExecution?.({ sessionId, sessionInputSubmitted: true })
      })
      await updates
      if (answer.reportedModelId) await context.onNativeExecution?.({ modelId: answer.reportedModelId, modelIdSource: 'native-init' })
      await context.onDelta(answer.text)
      return answer
    })
  } catch (error) {
    controller.abort(error)
    input.cancelProducts?.()
    throw error
  } finally {
    cli?.release()
    await updates
  }
}
