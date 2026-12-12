/*
 * [INPUT]: Original Open Bot Avatar sceneFrame and the Jaciezyt public player.
 * [OUTPUT]: Full protocol effects on active states. Settled idle portraits rely on native gaze and blinks.
 * [POS]: Rendering adapter only; no custom artwork or keyframe choreography.
 * [PROTOCOL]: Update this header and the owning .folder.md when changed.
 */
import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react'
import type { BotAvatarElement } from '@bot-avatar/react'
import { createAvatarMotion, playCharacterActions, startAvatarMotion } from './motion'
import { avatarColors } from './theme'
import type { AvatarMotionState, BotAvatarId } from './index'

export function AvatarScene({ id, state, player, children }: {
  id: BotAvatarId; state: AvatarMotionState; player: RefObject<BotAvatarElement | null>; children: ReactNode
}) {
  const motion = useRef<HTMLSpanElement>(null)
  const body = useRef<HTMLSpanElement>(null)
  const back = useRef<SVGSVGElement>(null)
  const front = useRef<SVGSVGElement>(null)
  const frame = useMemo(() => createAvatarMotion(id), [id])
  const entered = useRef(false)
  useEffect(() => {
    const element = player.current
    if (!element) return
    // Public expression registry; the waiting pose holds narrow eyes between blinks.
    if (window.BotAvatar) window.BotAvatar.expressions['boai-waiting'] ??= { lid: 0.1, bend: 0, cut: 0 }
    element.expression = state === 'waiting' ? 'boai-waiting' : 'neutral'
    if ((state === 'working' || state === 'done') && window.BotAvatar) return playCharacterActions(element, state, window.BotAvatar.clips)
  }, [state, player])
  useEffect(() => {
    // The upstream animator mounts Done at rest. Enter from idle to show its crossing ribbons.
    if (!entered.current && state === 'done') frame(performance.now(), 'idle')
    entered.current = true
    return startAvatarMotion(() => {
      if (!motion.current || !body.current || !back.current || !front.current) return false
      const { scene, moving } = frame(performance.now(), state)
      // Working/Done body motion belongs to the native character actions.
      motion.current.style.transform = state === 'waiting' ? scene.motion : ''
      body.current.style.transform = `scale(${scene.body})`
      body.current.style.visibility = scene.body < 0.001 ? 'hidden' : 'visible'
      // Markup is produced by the pinned upstream renderer, not user input.
      back.current.innerHTML = scene.back
      front.current.innerHTML = scene.front
      return state !== 'idle' || moving
    })
  }, [frame, state])
  return <span className="boai-bot-stage" data-motion={state}>
    <svg ref={back} className="boai-bot-native-effects" data-native-layer="back" viewBox="-16 -16 132 132" fill={avatarColors[id]} aria-hidden="true" />
    <span className="boai-bot-space"><span ref={motion} className="boai-bot-motion">
      <span ref={body} className="boai-bot-portrait">{children}</span>
    </span></span>
    <svg ref={front} className="boai-bot-native-effects" data-native-layer="front" data-avatar-effect={state === 'idle' ? undefined : state} viewBox="-16 -16 132 132" fill={avatarColors[id]} aria-hidden="true" />
  </span>
}
