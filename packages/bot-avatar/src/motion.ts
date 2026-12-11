/*
 * [INPUT]: Six-state activity and the upstream public play() interface.
 * [OUTPUT]: Expressive cancellable head clips; stale completions cannot restart a previous loop.
 * [POS]: Renderer-independent motion adapter, using only upstream public clip channels.
 * [PROTOCOL]: Update this header and the owning .folder.md when changed.
 */
import type { AvatarAction, AvatarClip } from '@bot-avatar/core'
import type { AvatarMotionState } from './index'

const thinking: AvatarClip = { tracks: {
  roll: [[0, 0], [0.7, 15], [2.2, 15], [3, 0]],
  pitch: [[0, 0], [0.7, -9], [2.2, -9], [3, 0]],
  lid: [[0, 'base'], [0.7, 0.72], [2.2, 0.72], [3, 'base']],
} }
const working: AvatarClip = { tracks: {
  pitch: [[0, 0], [0.5, 11], [1, -3], [1.5, 11], [2, 0]],
  roll: [[0, 0], [0.5, -7], [1.5, 7], [2, 0]],
} }
const waiting: AvatarClip = { tracks: {
  roll: [[0, 0], [1, -9], [2.5, 6], [3.5, 0]],
} }
const reset: AvatarClip = { tracks: { roll: [[0, 0], [0.2, 0]] } }
export const stateActions: Partial<Record<AvatarMotionState, AvatarAction | AvatarClip>> = {
  thinking, working, waiting, blocked: 'shake', done: 'happy',
}

export function playAvatarState(player: { isConnected?: boolean; play(action: AvatarAction | AvatarClip): Promise<void> }, state: AvatarMotionState) {
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const repeat = state === 'thinking' || state === 'working' || state === 'waiting'
  const action = stateActions[state] ?? reset
  const play = () => {
    if (stopped) return
    void player.play(action).then(() => {
      if (!stopped && repeat) timer = setTimeout(play, 300)
    }).catch(() => { stopped = true })
  }
  play()
  return () => {
    stopped = true
    clearTimeout(timer)
    // Replacing a clip is the upstream cancellation API; don't touch private fields.
    if (player.isConnected !== false) void player.play(reset).catch(() => {})
  }
}
