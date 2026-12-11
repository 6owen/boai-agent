/*
 * [INPUT]: Original Open Bot Avatar sceneFrame and the Jaciezyt public player.
 * [OUTPUT]: Hair-themed native ribbons, working nod/shake, waiting eyes and happy completion.
 * [POS]: Rendering adapter only; no custom artwork or keyframe choreography.
 * [PROTOCOL]: Update this header and the owning .folder.md when changed.
 */
import { useEffect, useRef, type ReactNode, type RefObject } from 'react'
import type { BotAvatarElement } from '@bot-avatar/react'
import { pointerGaze } from 'open-bot-avatar'
import { createAvatarMotion, playWorkingActions, startAvatarMotion } from './motion'
import { avatarColors } from './theme'
import type { AvatarMotionState, BotAvatarId } from './index'

export function AvatarScene({ id, state, player, children }: {
  id: BotAvatarId; state: AvatarMotionState; player: RefObject<BotAvatarElement | null>; children: ReactNode
}) {
  const stage = useRef<HTMLSpanElement>(null)
  const motion = useRef<HTMLSpanElement>(null)
  const body = useRef<HTMLSpanElement>(null)
  const back = useRef<SVGSVGElement>(null)
  const front = useRef<SVGSVGElement>(null)
  const current = useRef(state)
  useEffect(() => { current.current = state }, [state])
  useEffect(() => {
    const element = player.current
    if (!element) return
    // Public expression registry; the waiting pose holds narrow eyes between blinks.
    if (window.BotAvatar) window.BotAvatar.expressions['boai-waiting'] ??= { lid: 0.1, bend: 0, cut: 0 }
    element.expression = state === 'done' ? 'happy' : state === 'waiting' ? 'boai-waiting' : 'neutral'
    if (state === 'working') return playWorkingActions(element)
  }, [state, player])
  useEffect(() => {
    const frame = createAvatarMotion(id)
    let target: { x: number; y: number } | null = null
    let blinking = false
    let failed = false
    const follow = (event: PointerEvent) => {
      if (stage.current) target = pointerGaze({ x: event.clientX, y: event.clientY }, stage.current.getBoundingClientRect())
    }
    const leave = () => { target = null }
    window.addEventListener('pointermove', follow, { passive: true })
    document.documentElement.addEventListener('pointerleave', leave)
    const stop = startAvatarMotion(() => {
      const now = performance.now()
      const { pose, scene, head } = frame(now, current.current, target)
      if (!motion.current || !body.current || !back.current || !front.current) return
      motion.current.style.transform = scene.motion
      body.current.style.transform = `scale(${scene.body})`
      body.current.style.visibility = scene.body < 0.001 ? 'hidden' : 'visible'
      // Markup is produced by the pinned upstream renderer, not user input.
      back.current.innerHTML = scene.back
      front.current.innerHTML = scene.front
      const element = player.current
      if (!element || failed) return
      if (element.pose !== head) element.pose = head
      const closing = pose.blink > 0.1
      if (closing && !blinking && current.current !== 'done' && current.current !== 'waiting') {
        // Native blink has its own layer, so it never interrupts nod/shake.
        void element.play('blink').catch(() => { failed = true })
      }
      blinking = closing
    })
    return () => {
      stop()
      window.removeEventListener('pointermove', follow)
      document.documentElement.removeEventListener('pointerleave', leave)
    }
  }, [id, player])
  return <span ref={stage} className="boai-bot-stage" data-motion={state}>
    <svg ref={back} className="boai-bot-native-effects" data-native-layer="back" viewBox="-16 -16 132 132" fill={avatarColors[id]} aria-hidden="true" />
    <span className="boai-bot-space"><span ref={motion} className="boai-bot-motion">
      <span ref={body} className="boai-bot-portrait">{children}</span>
    </span></span>
    <svg ref={front} className="boai-bot-native-effects" data-native-layer="front" data-avatar-effect={state === 'idle' ? undefined : state} viewBox="-16 -16 132 132" fill={avatarColors[id]} aria-hidden="true" />
  </span>
}
