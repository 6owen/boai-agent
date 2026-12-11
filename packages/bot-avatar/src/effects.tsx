/*
 * [INPUT]: The existing six-state avatar protocol and local generated transparent art.
 * [OUTPUT]: Scoped animated surroundings; no global canvas, timers, or application state.
 * [POS]: Presentation layer of @boai/bot-avatar, mounted only while playback is active.
 * [PROTOCOL]: Update this header and the owning .folder.md when changed.
 */
import type { AvatarMotionState } from './index'
import thinking from './assets/effects/thinking.png'
import working from './assets/effects/working.png'
import waiting from './assets/effects/waiting.png'
import blocked from './assets/effects/blocked.png'
import done from './assets/effects/done.png'

const art = { thinking, working, waiting, blocked, done }

export function AvatarEffects({ state }: { state: AvatarMotionState }) {
  if (state === 'idle') return null
  return <span className="boai-bot-fx" data-avatar-effect={state} aria-hidden="true">
    <img className="boai-bot-fx-art" src={art[state]} alt="" draggable={false} />
    {state === 'thinking' && <span className="boai-bot-orbit"><i /><i /></span>}
    {state === 'working' && <span className="boai-bot-speed"><i /><i /><i /></span>}
    {state === 'done' && <span className="boai-bot-confetti"><i /><i /><i /><i /></span>}
  </span>
}
