/*
 * [INPUT]: A visible Jaciezyt player and its row, message trigger or group tile.
 * [OUTPUT]: Native hover gaze, staggered list actions and quiet message greetings.
 * [POS]: Small portraits only. The host marks a list with data-bot-list and its rows with data-bot-zone.
 * [PROTOCOL]: Update this header and the owning .folder.md when changed.
 */
import type { BotAvatarElement } from '@bot-avatar/react'
import { schedule, type Gesture } from './list-motion'

export type AvatarMode = 'focus' | 'list' | 'message' | 'mini'

let pointer: { clientX: number; clientY: number } | undefined
let subscribers = 0
function remember(event: PointerEvent) {
  if (event.pointerType !== 'touch') pointer = { clientX: event.clientX, clientY: event.clientY }
}

// A row can load or scroll under a stationary cursor. Let the native zone apply its
// normal gaze math, without bubbling a synthetic pointer event through the app.
function align(zone: Element | null) {
  if (pointer && zone?.matches('[data-bot-zone]:hover')) {
    zone.dispatchEvent(new PointerEvent('pointermove', pointer))
  }
}
function scroll(event: Event) {
  if (!pointer || !document.elementFromPoint || !(event.target instanceof Element)) return
  const hit = document.elementFromPoint(pointer.clientX, pointer.clientY)
  if (hit && event.target.contains(hit)) align(hit.closest('[data-bot-zone]'))
}
// Keep the last position for the lifetime of the list. A large scroll can swap every
// visible player in a single commit before any of the new rows have loaded.
export function watchGaze() {
  if (subscribers++ === 0) {
    document.addEventListener('pointermove', remember, { passive: true })
    document.addEventListener('scroll', scroll, true)
  }
  return () => {
    if (--subscribers) return
    document.removeEventListener('pointermove', remember)
    document.removeEventListener('scroll', scroll, true)
    pointer = undefined
  }
}

export function bindInteraction(player: BotAvatarElement, mode: Exclude<AvatarMode, 'focus'>) {
  const message = mode === 'message'
  const mosaic = mode === 'mini'
  const zone = player.closest('[data-bot-zone]')
  const target = message ? player.closest('button') ?? player.parentElement : zone ?? player
  if (!target || (mosaic && !zone)) return
  if (!message) align(zone)
  let last = -Infinity
  const greet = (gesture: Gesture) => {
    if (!message && target.matches(':hover')) return false
    const now = performance.now()
    if (now - last < 2100 || !player.isConnected || document.hidden) return false
    last = now
    void player.play(gesture).catch(() => {})
    return true
  }
  const scope = mosaic ? target : target.closest('[data-bot-list]') ?? document.body
  const selected = target.matches('[aria-current]:not([aria-current="false"]), [aria-pressed="true"], [aria-selected="true"]')
  const unschedule = message ? undefined : schedule(scope, mosaic, selected, greet)
  let hover = 0
  const leave = () => clearTimeout(hover)
  const wave = () => { leave(); hover = window.setTimeout(() => greet('happy'), 170) }
  const enter = () => {
    if (message) return wave()
    leave()
    // The native handoff eases out the action before tracking the pointer.
    if (performance.now() - last < 2100) void player.play({ tracks: {} }).catch(() => {})
  }
  const focus = () => { if (!mosaic && target.matches(':focus-visible')) wave() }
  if (message && target.matches(':hover')) wave()
  target.addEventListener('pointerenter', enter)
  target.addEventListener('pointerleave', leave)
  target.addEventListener('focus', focus)
  target.addEventListener('blur', leave)
  return () => {
    leave()
    unschedule?.()
    target.removeEventListener('pointerenter', enter)
    target.removeEventListener('pointerleave', leave)
    target.removeEventListener('focus', focus)
    target.removeEventListener('blur', leave)
  }
}
