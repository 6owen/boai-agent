/*
 * [INPUT]: A local character, host presentation, real workflow state and playback preference.
 * [OUTPUT]: Focused six-state gaze, native list or message gestures, or a paused poster.
 * [POS]: Public React adapter. Use data-bot-list and data-bot-zone for whole-row interaction.
 * [PROTOCOL]: Update this header and the owning .folder.md when changed.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { BotAvatar as UpstreamAvatar, defineAvatar, type BotAvatarElement } from '@bot-avatar/react'
import { avatarPacks, avatarPoster } from './assets'
import { AvatarScene } from './effects'
import { botAvatarPresets, type AvatarMotionState, type BotAvatarId } from './index'
import { bindInteraction, watchGaze, type AvatarMode } from './interaction'
import { useAvatarMotion, useInView } from './playback'
import './effects.css'

export type { AvatarMode }
export { useAvatarMotion }

// Reuse four registered rigs as rows come and go instead of defining a pack per message.
const rig = (id: BotAvatarId) => 'boai-' + id
for (const { id } of botAvatarPresets) defineAvatar(rig(id), avatarPacks[id])

export function BotAvatar({ id = 'rin', mode = 'focus', state = 'idle', playing = true, explicitPlay = false, className, style }: {
  id?: BotAvatarId; mode?: AvatarMode; state?: AvatarMotionState; playing?: boolean; explicitPlay?: boolean; className?: string; style?: CSSProperties
}) {
  const host = useRef<HTMLSpanElement>(null)
  const allowed = useAvatarMotion(explicitPlay)
  const inView = useInView(host)
  useEffect(() => {
    if (playing && allowed && (mode === 'list' || mode === 'mini')) return watchGaze()
  }, [playing, allowed, mode])
  const active = playing && allowed && inView
  const motion = mode === 'focus' ? state : 'idle'
  return <span ref={host} className={className} data-bot-avatar={id} data-avatar-mode={mode} data-avatar-state={active ? motion : 'still'}
    style={{ display: 'inline-block', position: 'relative', width: '100%', height: '100%', ...style }}>
    <img src={avatarPoster(id)} alt="" draggable={false} className="boai-bot-poster" />
    {active && <LiveAvatar key={id + mode} id={id} mode={mode} state={motion} />}
  </span>
}

function LiveAvatar({ id, state, mode }: { id: BotAvatarId; state: AvatarMotionState; mode: AvatarMode }) {
  const element = useRef<BotAvatarElement>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (mode !== 'focus' && ready && element.current) return bindInteraction(element.current, mode)
  }, [mode, ready])
  const focus = mode === 'focus'
  const portrait = <UpstreamAvatar ref={element} rig={rig(id)} track={focus ? 'page' : 'hover'} idle={focus ? undefined : '0 0'}
    data-bot-ready={ready ? '' : undefined} onLoad={() => setReady(true)} aria-hidden="true" inert={mode === 'message'}
    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: ready ? 1 : 0 }} />
  return focus ? <AvatarScene id={id} state={state} player={element}>{portrait}</AvatarScene> : portrait
}
