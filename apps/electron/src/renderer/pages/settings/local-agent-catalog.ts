import type { LaunchProfile } from '@boai/shared/domain'
import { localAgentProvider, type DetectedLocalAgent } from '@boai/shared/domain/local-configs'

export function matchesCandidate(profile: LaunchProfile, candidate: DetectedLocalAgent) {
  return (profile.protocol ?? 'acp') === candidate.protocol
    && profile.runtimePlugin?.pluginId === candidate.runtimePlugin?.pluginId
    && profile.runtimePlugin?.providerId === candidate.runtimePlugin?.providerId
    && (candidate.localConfigId ? profile.localConfigId === candidate.localConfigId : !profile.localConfigId && profile.executable === candidate.executable)
}

// Only the two registered standalone bridges are interchangeable with a native install in the catalog.
function nativeProtocol(candidate: DetectedLocalAgent) {
  if (candidate.protocol === 'acp' && candidate.name === 'Claude Code ACP') return 'claude-cli'
  if (candidate.protocol === 'acp' && candidate.name === 'Codex ACP') return 'codex-app-server'
  if (candidate.protocol === 'claude-cli' || candidate.protocol === 'codex-app-server') return candidate.protocol
}

export function availableAgentCandidates(profiles: LaunchProfile[], candidates: DetectedLocalAgent[]) {
  return candidates.filter(candidate => {
    const native = nativeProtocol(candidate)
    if (native && candidate.protocol !== native && candidates.some(other =>
      other.protocol === native && other.localConfigId === candidate.localConfigId && other.availability === 'available')) return false

    return !profiles.some(profile => {
      if (!profile.useExistingLogin || profile.args.length || Object.keys(profile.runtimePlugin?.config ?? {}).length) return false
      if (profile.codexHome && !candidate.localConfigId) return false
      if (matchesCandidate(profile, candidate)) return true
      if (profile.localConfigId !== candidate.localConfigId) return false
      // Managed updates can move a provider's default executable away from its PATH install.
      if (native) return profile.protocol === native
      const provider = localAgentProvider(candidate)
      return candidate.protocol === 'runtime-plugin' && !!provider && localAgentProvider(profile) === provider
        && profile.runtimePlugin?.pluginId === candidate.runtimePlugin?.pluginId && profile.runtimePlugin?.providerId === candidate.runtimePlugin?.providerId
    })
  })
}
