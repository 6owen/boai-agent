/*
 * [INPUT]: Six-state activity, character identity and a monotonic animation clock.
 * [OUTPUT]: Native work happy eyes/hops/nods, frequent original ribbon sweeps and unchanged Done.
 * [POS]: Public animation bridge; reuses both upstream engines without generated effects.
 * [PROTOCOL]: Update this header and the owning .folder.md when changed.
 */
import { computePose, createAnimator, sceneFrame, stateDefinition, type AvatarDefinition, type AvatarStateDefinition } from 'open-bot-avatar'
import type { AvatarClip, BotAvatarElement } from '@bot-avatar/core'
import type { AvatarMotionState, BotAvatarId } from './index'
import { avatarColors, themeRibbons } from './theme'

// A head envelope for native ribbon clearance only; this silhouette is never painted.
export const motionDefinitions: Record<BotAvatarId, AvatarDefinition> = Object.fromEntries(
  (['rin', 'nadeshiko'] as const).map(id => [id, {
    version: 1, id, name: id,
    body: { path: 'M50 12A34 38 0 1 1 50 88A34 38 0 1 1 50 12Z' },
    eyes: { x: 50, y: 50, spacing: 14, scale: 1 },
  }]),
) as Record<BotAvatarId, AvatarDefinition>

// Open Bot Avatar uses FNV-1a for definition IDs. Match its seed so pose and
// scene are on the same per-character clock and ribbon schedule.
function seedFor(id: string) {
  let seed = 2166136261
  for (let i = 0; i < id.length; i++) seed = Math.imul(seed ^ id.charCodeAt(i), 16777619)
  return seed >>> 0
}

// Replay the original first work sweep every four seconds. Its 1.2–2.4 s
// lead-in plus 1.5 s sweep fit entirely inside the cycle, so no motion is cut
// short or sped up; only the long idle gap between sweeps is reduced.
const nativeWorking = stateDefinition('working')
const frequentWorking: AvatarStateDefinition = {
  ...nativeWorking,
  pose: context => nativeWorking.pose({ ...context, stateAge: Math.max(0, context.stateAge ?? context.time) % 4 }),
}

export function createAvatarMotion(id: BotAvatarId) {
  const animator = createAnimator()
  const definition = motionDefinitions[id]
  return (now: number, state: AvatarMotionState) => {
    const mood = state === 'done' ? 'happy' : 'neutral'
    const motion = state === 'working' ? frequentWorking : state
    const step = animator.step({ now, state: motion, mood, target: null, reducedMotion: false })
    const options = { time: now / 1000, state: motion, mood, color: avatarColors[id], ...step } as const
    const pose = computePose({ ...options, seed: seedFor(id), reducedMotion: false, blend: step.motionBlend })
    const scene = sceneFrame(definition, options)
    scene.back = themeRibbons(scene.back, id)
    scene.front = themeRibbons(scene.front, id)
    return { pose, scene }
  }
}

export function playCharacterActions(player: Pick<BotAvatarElement, 'play' | 'isConnected'>, state: 'working' | 'done', clips: Record<string, AvatarClip>) {
  // Reuse the happy action's eyes, jump and landing with the original nod.
  // Native eye tracks return to the base look before the six-second rest.
  const action = state === 'done' ? 'happy' : { tracks: {
    ...clips.nod.tracks, y: clips.happy.tracks.y, sy: clips.happy.tracks.sy,
    lid: clips.happy.tracks.lid, bend: clips.happy.tracks.bend,
  } }
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const play = () => {
    if (stopped) return
    void player.play(action).then(() => {
      if (stopped) return
      if (state === 'working') timer = setTimeout(play, 6000)
      else play()
    }).catch(() => { stopped = true })
  }
  play()
  return () => {
    stopped = true
    clearTimeout(timer)
    // Replacing with an empty action uses the engine's own 0.2 s handoff.
    if (player.isConnected) void player.play({ tracks: {} }).catch(() => {})
  }
}

export function startAvatarMotion(read: () => void) {
  let stopped = false
  let scheduled = 0
  const tick = () => {
    if (stopped) return
    read()
    if (!stopped) scheduled = requestAnimationFrame(tick)
  }
  tick()
  return () => { stopped = true; cancelAnimationFrame(scheduled) }
}
