/*
 * [INPUT]: Stable avatar state names and built-in demo character identities.
 * [OUTPUT]: Platform-neutral six-state contract and Jaciezyt demo catalog.
 * [POS]: Public bot-avatar entry; no browser, React or image imports.
 * [PROTOCOL]: Update this header and the owning .folder.md when changed.
 */
export const avatarMotionStates = ['idle', 'thinking', 'working', 'waiting', 'blocked', 'done'] as const
export type AvatarMotionState = typeof avatarMotionStates[number]
export const botAvatarPresets = [{ id: 'rin', name: 'Rin' }, { id: 'nadeshiko', name: 'Nadeshiko' }] as const
export type BotAvatarId = typeof botAvatarPresets[number]['id']

/** Display compatibility only: never rewrite the employee's saved legacy identity. */
export function resolveBotAvatarId(id: string): BotAvatarId {
  if (id === 'rin' || id === 'nadeshiko') return id
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.codePointAt(0)!) >>> 0
  return botAvatarPresets[hash % botAvatarPresets.length].id
}
