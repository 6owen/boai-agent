/*
 * [INPUT]: Local Rin and Nadeshiko packs from the pinned upstream revision.
 * [OUTPUT]: Offline character packs and flat-image fallback sources.
 * [POS]: Image-bearing entry, separate from the platform-neutral state contract.
 * [PROTOCOL]: Update this header and the owning .folder.md when changed.
 */
import type { AvatarPack } from '@bot-avatar/core'
import type { BotAvatarId } from './index'
import rin from './assets/rin.json'
import nadeshiko from './assets/nadeshiko.json'

// Maker metadata is descriptive; rendering only consumes the rig and layers.
function pack({ version, name, rig, layers }: Pick<AvatarPack, 'version' | 'name' | 'rig' | 'layers'>): AvatarPack {
  return { format: 'bot-avatar-pack', version, name, rig, layers }
}
export const avatarPacks = { rin: pack(rin), nadeshiko: pack(nadeshiko) }
export function avatarPoster(id: BotAvatarId) {
  const { flat, face } = avatarPacks[id].layers
  return flat ?? face
}
