/*
 * [INPUT]: 已确认的 ACP 启动项、取消信号、任务与审批回调。
 * [OUTPUT]: 指定登录目录/Node 启动、握手及会话验证、隔离凭据的任务执行和进程树回收。
 * [POS]: runtime/adapters/acp 的 ACP v1 stdio 客户端；外部程序在主机执行。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */

import { AcpAgent } from '@mastra/acp'
import { acpChildEnvironment } from '@boai/runtime-plugins/mastra-acp'
import { probeAcp } from '@boai/runtime-plugins/acp'
import { mkdir } from 'node:fs/promises'
import type { LaunchProfile } from '@boai/shared/domain/backends'
import type { ToolEvent } from '@boai/shared/domain'
import { executableIdentity } from '../../modules/backends/profiles'
interface ExternalRequest {
  profile: LaunchProfile
  cwd: string
  privateHome?: string
  signal: AbortSignal
  modelId?: string
  prompt?: string
  executionPermission?: import('@boai/shared/domain/execution').ExecutionPermission
  approve(description: string): Promise<boolean>
  onTool(event: ToolEvent): Promise<void>
}

type AcpResult = { text: string; sessionId: string }
type Verified = NonNullable<LaunchProfile['verified']>

/** An explicit connection test also records program metadata. Ordinary turns open one ACP connection. */
export function runAcp(input: ExternalRequest & { prompt?: undefined }): Promise<AcpResult & { verified: Verified }>
export function runAcp(input: ExternalRequest & { prompt: string }): Promise<AcpResult>
export async function runAcp(input: ExternalRequest) {
  const { profile, cwd, signal } = input
  signal.throwIfAborted()
  if (process.platform === 'win32') throw new Error('UNSUPPORTED：外部进程树取消尚未在 Windows 开放')
  const file = await executableIdentity(profile.executable)
  await mkdir(cwd, { recursive: true })
  const home = profile.useExistingLogin ? process.env.HOME : input.privateHome ?? cwd + '.home'
  if (home && !profile.useExistingLogin) await mkdir(home, { recursive: true })
  const node = profile.runtime === 'node'
  const env: NodeJS.ProcessEnv = {
    PATH: process.env.PATH, LANG: process.env.LANG ?? 'en_US.UTF-8', TMPDIR: cwd, TMP: cwd, TEMP: cwd,
    ...(home && { HOME: home, USERPROFILE: home }),
    ...(profile.useExistingLogin && profile.codexHome && { CODEX_HOME: profile.codexHome }),
    ...(node && { ELECTRON_RUN_AS_NODE: '1' }),
  }
  let verified: Verified | undefined
  if (input.prompt === undefined) {
    const { name, version, protocolVersion } = await probeAcp({
      launch: { executable: file.path, args: profile.args, runtime: profile.runtime, cwd, privateHome: home ?? cwd, config: {} },
      signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      emit() {},
      async tool() { throw new Error('连接核对期间无法调用工具') },
      async action() { return {} },
    }, env)
    verified = { name, version, protocolVersion, checkedAt: new Date().toISOString() }
  }
  const agent = new AcpAgent({
    id: 'boai-external-task', description: 'BOAI external employee task', cwd, model: input.modelId || undefined, initialize: { clientCapabilities: {} },
    command: node ? process.execPath : file.path, args: node ? [file.path, ...profile.args] : profile.args,
    env: acpChildEnvironment(env),
    createClient: client => ({
      sessionUpdate: update => client.sessionUpdate(update),
      requestPermission: request => client.requestPermission(request),
    }),
    async onPermissionRequest(request) {
      const option = request.options.find(item => item.kind === 'allow_once')
      if (!signal.aborted && option && request.sessionId === agent.connection.sessionId
        && input.executionPermission !== 'read-only'
        && (input.executionPermission === 'full-access' || await input.approve(request.toolCall.title ?? '外部工具请求')) && !signal.aborted) {
        return { outcome: { outcome: 'selected', optionId: option.optionId } }
      }
      return { outcome: { outcome: 'cancelled' } }
    },
  })
  signal.throwIfAborted()
  const abort = () => agent.connection.disconnect()
  signal.addEventListener('abort', abort, { once: true })
  try {
    await agent.getAvailableModels()
    signal.throwIfAborted()
    const sessionId = agent.connection.sessionId
    if (!sessionId) throw new Error('外部 Agent 未返回 ACP 会话标识')
    if (input.prompt === undefined) return { text: '', sessionId, verified }
    let text = '', bytes = 0
    for await (const event of agent.connection.promptStream(input.prompt, signal)) {
      if (event.type === 'text') {
        bytes += Buffer.byteLength(event.text)
        if (bytes > 2 * 1024 * 1024) throw new Error('外部输出超过限制')
        text += event.text
      } else if (event.update.sessionUpdate === 'tool_call' || event.update.sessionUpdate === 'tool_call_update') {
        const update = event.update
        const status = update.status === 'failed' || update.status === 'completed' ? update.status : 'running'
        await input.onTool({ id: update.toolCallId, name: '外部工具', detail: (update.title ?? '外部工具进度').slice(0, 2000),
          status, createdAt: new Date().toISOString() })
      }
    }
    signal.throwIfAborted()
    if (!text.trim()) throw new Error('外部程序没有返回可见运行报告')
    return { sessionId, text }
  } finally {
    signal.removeEventListener('abort', abort)
    agent.connection.disconnect()
  }
}
