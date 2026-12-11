/*
 * [INPUT]: Character identity, six-state activity and host playback preference.
 * [OUTPUT]: Jaciezyt live avatar with six-state VFX; local poster when paused/hidden/reduced-motion.
 * [POS]: Public React adapter; independent of employee storage, application UI and IPC.
 * [PROTOCOL]: Update this header and the owning .folder.md when changed.
 */
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { BotAvatar as UpstreamAvatar, type BotAvatarElement } from '@bot-avatar/react'
import { avatarPacks, avatarPoster } from './assets'
import { playAvatarState } from './motion'
import { AvatarEffects } from './effects'
import type { AvatarMotionState, BotAvatarId } from './index'
import './effects.css'

const media = () => window.matchMedia?.('(prefers-reduced-motion: reduce)')
const visible = () => !document.hidden
const automatic = () => visible() && !media()?.matches
function subscribe(changed: () => void) {
  const query = media()
  query?.addEventListener('change', changed)
  document.addEventListener('visibilitychange', changed)
  return () => { query?.removeEventListener('change', changed); document.removeEventListener('visibilitychange', changed) }
}

export function BotAvatar({ id = 'rin', state = 'idle', playing = true, explicitPlay = false, className, style }: {
  id?: BotAvatarId; state?: AvatarMotionState; playing?: boolean; explicitPlay?: boolean; className?: string; style?: CSSProperties
}) {
  const allowed = useSyncExternalStore(subscribe, explicitPlay ? visible : automatic, () => false)
  const active = playing && allowed
  return <span className={className} data-bot-avatar={id} data-avatar-state={active ? state : 'still'}
    style={{ display: 'inline-block', position: 'relative', width: '100%', height: '100%', ...style }}>
    {active ? <LiveAvatar key={id} id={id} state={state} /> : <img src={avatarPoster(id)} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />}
  </span>
}

function LiveAvatar({ id, state }: { id: BotAvatarId; state: AvatarMotionState }) {
  const element = useRef<BotAvatarElement>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (ready && element.current) return playAvatarState(element.current, state)
  }, [ready, state])
  return <span className="boai-bot-stage" data-motion={state}>
    <span className="boai-bot-portrait">
      {!ready && <img src={avatarPoster(id)} alt="" draggable={false} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />}
      <UpstreamAvatar ref={element} pack={avatarPacks[id]} track="page" onLoad={() => setReady(true)}
        aria-hidden="true" style={{ width: '100%', height: '100%', opacity: ready ? 1 : 0 }} />
    </span>
    <AvatarEffects key={state} state={state} />
  </span>
}
