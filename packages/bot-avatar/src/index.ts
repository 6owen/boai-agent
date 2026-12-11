/*
 * [INPUT]: Stable avatar state names and built-in demo character identities.
 * [OUTPUT]: Five-character catalog and six-state contract with a frozen two-character legacy mapping.
 * [POS]: Public bot-avatar entry; no browser, React or image imports.
 * [PROTOCOL]: Update this header and the owning .folder.md when changed.
 */
export const avatarMotionStates = ['idle', 'thinking', 'working', 'waiting', 'blocked', 'done'] as const
export type AvatarMotionState = typeof avatarMotionStates[number]
export const botAvatarPresets = [
  { id: 'rin', name: 'Rin' }, { id: 'nadeshiko', name: 'Nadeshiko' },
  { id: 'ram', name: '拉姆' }, { id: 'rem', name: '蕾姆' },
  { id: 'mikasa', name: '三笠' },
] as const
export type BotAvatarId = typeof botAvatarPresets[number]['id']
const legacyAvatarIds = ['rin', 'nadeshiko'] as const

/** Display compatibility only: never rewrite the employee's saved legacy identity. */
export function resolveBotAvatarId(id: string): BotAvatarId {
  const preset = botAvatarPresets.find(preset => preset.id === id)
  if (preset) return preset.id
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.codePointAt(0)!) >>> 0
  return legacyAvatarIds[hash % legacyAvatarIds.length]
}
