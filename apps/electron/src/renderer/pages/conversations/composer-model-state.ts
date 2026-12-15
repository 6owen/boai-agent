/*
 * [OUTPUT]: Codex明确网关来源固定Responses/原模型与连接revision，进程私有provider与凭据环境；原生来源选项和非模型能力保持。
 * [INPUT]: 员工已保存连接、原生/网关模型目录及已验证直连API能力。
 * [OUTPUT]: 会话服务商、模型与推理选项；局部修改保留原生权限和运行绑定。
 * [POS]: composer模型菜单纯投影。
 * [PROTOCOL]: 变化同步Header与所属.folder.md。
 */
import type { ChatModelSelection, Connection, DigitalAgent, ExecutionBackend, LaunchProfile } from '@boai/shared/domain'
import type { NativeAgentInfo } from '@boai/shared/domain/execution'
import { piGatewayThinkingMap } from '@boai/shared/domain/plugin-model-source'
import { gatewayEffortLevels, supportsThinkingControl, type ThinkingLevel } from '@boai/shared/domain/model-preferences'

import { agentModelConnections, selectAgentProfile } from '@/components/employee/agent-model-selection'

export interface ComposerSource { key: string; label: string; executionBackend: ExecutionBackend; connectionId: string }
export function composerSourceKey({ executionBackend, connectionId }: Pick<ChatModelSelection, 'executionBackend' | 'connectionId'>) {
  return JSON.stringify([executionBackend.kind, executionBackend.kind === 'mastra-model' ? '' : executionBackend.profileId, connectionId])
}

export function composerSources(agent: DigitalAgent, connections: Connection[], profiles: LaunchProfile[]): ComposerSource[] {
  const sources: ComposerSource[] = []
  const add = (label: string, executionBackend: ExecutionBackend, connectionId: string) =>
    sources.push({ key: composerSourceKey({ executionBackend, connectionId }), label, executionBackend, connectionId })
  for (const connection of connections) add(connection.name, { kind: 'mastra-model' }, connection.id)
  for (const profile of profiles) {
    if (profile.disabled) continue
    const { executionBackend } = selectAgentProfile(agent, profile)
    if (executionBackend.kind === 'acp-local' && (agent.systemRole === 'core' || agent.allowCommands || agent.skillIds.length || agent.knowledgeIds.length)) continue
    const claudeWithApi = executionBackend.kind === 'claude-local' && !profile.useExistingLogin
    if (!claudeWithApi) add(profile.name, executionBackend, '')
    if (claudeWithApi || executionBackend.kind === 'codex-local' || executionBackend.kind === 'runtime-plugin') {
      for (const connection of agentModelConnections({ ...agent, executionBackend }, connections, profile))
        add(profile.name + ' · ' + connection.name, executionBackend, connection.id)
    }
  }
  return sources
}

export type ComposerModel = NonNullable<NativeAgentInfo['models']>[number]
export const effortNames: Record<string, string> = { auto: '默认', none: '无', off: '无', minimal: '最低', low: '低', medium: '中等', high: '高', xhigh: '超高', max: '最高' }
export type ComposerModelPatch = Partial<Pick<DigitalAgent, 'modelId' | 'thinkingLevel' | 'nativeOptions'>>
export function composerEfforts(agent: DigitalAgent, connection: Connection | undefined, models: ComposerModel[]) {
  const native = agent.executionBackend && agent.executionBackend.kind !== 'mastra-model'
  if (!native && connection?.gateway) {
    const levels = gatewayEffortLevels(connection, models.find(item => item.value === (agent.modelId || connection.defaultModel))?.supportedEffortLevels)
    // Keep a way back to default when a formerly advertised preference disappears.
    return levels.length || agent.thinkingLevel && agent.thinkingLevel !== 'auto' ? ['auto', ...levels] : []
  }
  if (!native) return connection && supportsThinkingControl(connection, agent.modelId) ? ['auto', 'off', 'low', 'high', 'max'] : []
  const modelId = agent.modelId || connection?.defaultModel
  const model = modelId ? models.find(item => item.value === modelId) : models.find(item => item.isDefault)
  let levels = model?.supportedEffortLevels ?? []
  if (connection?.gateway && agent.executionBackend?.kind === 'runtime-plugin' && agent.executionBackend.pluginId === 'boai.runtime.pi') {
    levels = Object.values(piGatewayThinkingMap(levels)).filter(value => value !== null)
  }
  return levels.length ? ['', ...new Set(levels)] : []
}
export function composerEffortPatch(agent: DigitalAgent, value: string): ComposerModelPatch {
  return agent.executionBackend && agent.executionBackend.kind !== 'mastra-model'
    ? { nativeOptions: { ...agent.nativeOptions, effort: value || undefined } }
    : { thinkingLevel: value as ThinkingLevel }
}
export function composerModelPatch(agent: DigitalAgent, model: ComposerModel): ComposerModelPatch {
  if ((!agent.executionBackend || agent.executionBackend.kind === 'mastra-model') && agent.thinkingLevel && agent.thinkingLevel !== 'auto' && model.supportedEffortLevels && !model.supportedEffortLevels.includes(agent.thinkingLevel)) {
    return { modelId: model.value, thinkingLevel: 'auto' }
  }
  if (model.supportedEffortLevels && agent.nativeOptions?.effort && !model.supportedEffortLevels.includes(agent.nativeOptions.effort)) {
    return { modelId: model.value, nativeOptions: { ...agent.nativeOptions, effort: undefined } }
  }
  return { modelId: model.value }
}
