/*
 * [INPUT]: Employee-selected OpenCode executable and optional authorized model source.
 * [OUTPUT]: Standard Mastra ACP launch options.
 * [POS]: OpenCode configuration only.
 * [PROTOCOL]: Update Header and .folder.md on changes.
 */
import type { RuntimeLaunch, RuntimeModelSource } from '@boai/runtime-plugin-sdk'
import { standardAcpOptions } from './acp'
import { opencodeGatewaySource } from './gateway-source'

export function opencodeAcpOptions(launch: RuntimeLaunch, env: NodeJS.ProcessEnv, source?: RuntimeModelSource) {
  const gateway = source && opencodeGatewaySource(source, env)
  return standardAcpOptions(launch, gateway?.env ?? env, gateway?.modelId)
}
