/* Claude-specific launch and resume options for the published ACP bridge. */
import { adapterEntry, type AcpDriverOptions } from '@boai/runtime-plugins/mastra-acp'
const prefix = 'boai-mastra-acp:1:'
export function claudeAcpOptions(options: { env: NodeJS.ProcessEnv; modeId?: string; modelId?: string; thinkingOptionId?: string }): AcpDriverOptions {
  return { requireClaudeToolId: true,
    nativeToolName(meta) {
      const name = (meta?.claudeCode as { toolName?: unknown } | undefined)?.toolName
      return typeof name === 'string' ? name : undefined
    }, async configure(input, _url, executable) {
    const resume = input.resumeRef?.slice(prefix.length)
    if (input.resumeRef && (!input.resumeRef.startsWith(prefix) || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(resume ?? ''))) throw new Error('Claude ACP 会话引用无效')
    return { command: process.execPath, args: [adapterEntry('@agentclientprotocol/claude-agent-acp')], reference: prefix, expectedSession: resume,
      env: { ...options.env, CLAUDE_CODE_EXECUTABLE: await executable(), CLAUDE_AGENT_ACP_PROTOCOL: 'v1', ELECTRON_RUN_AS_NODE: '1' },
      session: { ...(options.modeId ? { configOptions: [{ configId: 'mode', value: options.modeId }] } : {}), _meta: {
        systemPrompt: { append: input.instructions }, claudeCode: { options: {
          ...(resume ? { resume } : {}), ...(options.modelId ? { model: options.modelId } : {}),
          ...(options.thinkingOptionId ? { effort: options.thinkingOptionId } : {}),
          ...(options.modeId && options.modeId !== 'bypassPermissions' ? { allowDangerouslySkipPermissions: false } : {}),
        } },
      } },
    }
  } }
}
