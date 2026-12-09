// A chat model change cannot supply a new execution permission or replace employee settings.
import type { ChatModelSelection, DigitalAgent } from './index'
import { executionPermissionNativeOptions } from './execution'

export function chatSelection(agent: DigitalAgent): ChatModelSelection {
  const executionBackend = agent.executionBackend ?? { kind: 'mastra-model' }
  // Older task-only ACP bindings can still contain the preceding API connection and model.
  if (executionBackend.kind === 'acp-local' && agent.connectionId) return { executionBackend, connectionId: '', modelId: '', effort: '' }
  return { executionBackend, connectionId: agent.connectionId, modelId: agent.modelId,
    effort: executionBackend.kind === 'mastra-model' ? agent.thinkingLevel ?? 'auto' : agent.nativeOptions?.effort ?? '' }
}

export function chatModelForAgent(agent: DigitalAgent, choice: ChatModelSelection): DigitalAgent {
  const { executionBackend, connectionId, modelId, effort } = choice
  const native = executionBackend.kind !== 'mastra-model'
  const previousOptions = executionBackend.kind === agent.executionBackend?.kind ? agent.nativeOptions : undefined
  const options = native ? executionPermissionNativeOptions(executionBackend.kind,
    { ...previousOptions, ...(agent.executionPermission || previousOptions ? {} : { useNativePermissions: true }), effort: effort || undefined },
    agent.executionPermission) : undefined
  return { ...agent, executionBackend, connectionId, modelId, nativeOptions: options,
    thinkingLevel: native ? agent.thinkingLevel : effort || 'auto', allowBrowser: !native }
}
