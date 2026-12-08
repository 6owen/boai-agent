import type { LaunchProfile } from '@boai/shared/domain'
import type { DetectedLocalAgent } from '@boai/shared/domain/local-configs'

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
      // BOAI-managed upgrades can install the same native CLI at another path.
      return native && profile.protocol === native && profile.localConfigId === candidate.localConfigId
    })
  })
}
