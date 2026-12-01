/*
 * [INPUT]: Ephemeral employee authorization and provider session-open requests.
 * [OUTPUT]: Per-launch instructions and the current run's HTTP MCP capability.
 * [POS]: BOAI-owned directory plugin loaded only by its private Paseo worker.
 * [PROTOCOL]: Update the runtime-plugins map when the integration changes.
 */
import { getEnvironmentData } from 'node:worker_threads'
import type { PluginServerContext } from '@getpaseo/plugin/server'

export default function contribute(server: PluginServerContext) {
  const context = getEnvironmentData('boai.paseo.session-open')
  const remove = server.addHook('agent.open.before', async ({ request }) => {
    if (request.provider !== context.providerId || request.background || request.purpose !== 'interactive') return
    return {
      ...request,
      appendSystemPrompt: [...(request.appendSystemPrompt ?? []), context.instructions],
      mcpServers: {
        ...request.mcpServers,
        ...(context.mcpUrl ? { boai: { type: 'http' as const, url: context.mcpUrl } } : {}),
      },
    }
  })
  context.ready = true
  return remove
}
