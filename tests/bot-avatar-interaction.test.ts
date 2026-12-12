// @vitest-environment jsdom
/*
 * [INPUT]: Real player adapter, controllable visibility and native action spies.
 * [OUTPUT]: List cadence, hover handoff, quiet history, bounded lifetimes and small-canvas alignment.
 * [POS]: Employee avatar interaction regressions, independent of the desktop and GPU.
 * [PROTOCOL]: Update this header and tests/.folder.md when changed.
 */
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { BotAvatar } from '@boai/bot-avatar/react'
import { bindInteraction, type AvatarMode } from '../packages/bot-avatar/src/interaction'

const cleanups: Array<() => void> = []
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
})
afterEach(() => {
  while (cleanups.length) cleanups.pop()!()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function mount(mode: Exclude<AvatarMode, 'focus'>, scope: HTMLElement, zone = document.createElement('button')) {
  if (mode !== 'message') zone.dataset.botZone = ''
  const player = document.createElement('span') as Parameters<typeof bindInteraction>[0]
  const play = vi.fn(async (_action: unknown) => {})
  player.play = play
  zone.append(player)
  scope.append(zone)
  const stop = bindInteraction(player, mode)!
  cleanups.push(() => { stop(); zone.remove() })
  return { zone, play }
}

it('staggers only the four approved gestures and releases the shared clock when the list empties', () => {
  const scope = document.createElement('div')
  scope.dataset.botList = ''
  document.body.append(scope)
  cleanups.push(() => scope.remove())
  let seed = 9
  vi.spyOn(Math, 'random').mockImplementation(() => (seed = seed * 16807 % 2147483647) / 2147483647)
  const events: { at: number; action: unknown }[] = []
  const rows = Array.from({ length: 4 }, () => mount('list', scope))
  rows.forEach(({ play }) => play.mockImplementation(async action => { events.push({ at: performance.now(), action }) }))
  expect(vi.getTimerCount()).toBe(1)
  vi.advanceTimersByTime(48000)
  expect(events[0].action).toBe('happy')
  expect(new Set(events.map(event => event.action))).toEqual(new Set(['happy', 'shake', 'blink2', 'angry']))
  for (const { play } of rows) {
    expect(play.mock.calls.length).toBeGreaterThanOrEqual(8)
    const actions = play.mock.calls.map(([action]) => action)
    expect(actions.every((action, i) => action !== actions[i - 1])).toBe(true)
  }
  const strong = events.filter(event => event.action === 'angry' || event.action === 'shake')
  for (const [index, event] of strong.entries()) {
    const next = strong[index + 1]
    if (next) expect(next.at - event.at).toBeGreaterThanOrEqual(event.action === 'angry' ? 1950 : 1550)
  }
  while (cleanups.length) cleanups.pop()!()
  expect(vi.getTimerCount()).toBe(0)
})

it('hands a playing gesture back to native gaze and skips hovered rows without stopping their neighbors', () => {
  const first = document.createElement('button')
  first.setAttribute('aria-current', 'page')
  const row = mount('list', document.body, first)
  const neighbor = mount('list', document.body)
  vi.advanceTimersByTime(220)
  expect(row.play).toHaveBeenCalledWith('happy')
  const hovered = vi.spyOn(row.zone, 'matches').mockImplementation(selector => selector === ':hover')
  row.zone.dispatchEvent(new Event('pointerenter'))
  expect(row.play).toHaveBeenLastCalledWith({ tracks: {} })
  vi.advanceTimersByTime(7000)
  expect(row.play).toHaveBeenCalledTimes(2)
  expect(neighbor.play).toHaveBeenCalled()
  hovered.mockRestore()
  row.zone.dispatchEvent(new Event('pointerleave'))
  vi.advanceTimersByTime(5000)
  expect(row.play.mock.calls.length).toBeGreaterThan(2)
})

it('keeps message history quiet, cancels drive-by greetings and shares one slow beat per mosaic', () => {
  const message = mount('message', document.body)
  vi.advanceTimersByTime(10000)
  expect(message.play).not.toHaveBeenCalled()
  message.zone.dispatchEvent(new Event('pointerenter'))
  vi.advanceTimersByTime(100)
  message.zone.dispatchEvent(new Event('pointerleave'))
  vi.advanceTimersByTime(170)
  expect(message.play).not.toHaveBeenCalled()
  message.zone.dispatchEvent(new Event('pointerenter'))
  vi.advanceTimersByTime(170)
  expect(message.play).toHaveBeenCalledWith('happy')
  const mosaic = document.createElement('button')
  const members = Array.from({ length: 4 }, () => mount('mini', document.body, mosaic))
  expect(vi.getTimerCount()).toBe(1)
  vi.advanceTimersByTime(4500)
  expect(members.flatMap(({ play }) => play.mock.calls)).toEqual([['happy']])
})

it('retains the pointer across a full viewport swap and forgets it on unmount', async () => {
  vi.stubGlobal('PointerEvent', MouseEvent)
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  let visible!: (inView: boolean) => void
  vi.stubGlobal('IntersectionObserver', class {
    constructor(private readonly callback: IntersectionObserverCallback) {}
    observe(target: Element) {
      visible = inView => this.callback([{ target, isIntersecting: inView, intersectionRatio: +inView } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
    }
    unobserve() {}
    disconnect() {}
  })
  const host = document.createElement('div'), root = createRoot(host)
  const show = (inView: boolean) => act(async () => visible(inView))
  const load = () => act(async () => { host.querySelector('bot-avatar')!.dispatchEvent(new Event('load')) })
  const pointer = vi.fn()
  const render = async () => {
    await act(async () => root.render(h('button', { 'data-bot-zone': '' }, h(BotAvatar, { mode: 'list' }))))
    const zone = host.querySelector('button')!
    vi.spyOn(zone, 'matches').mockImplementation(selector => selector.includes(':hover'))
    zone.addEventListener('pointermove', pointer)
    await show(true)
    await load()
  }
  try {
    await render()
    document.dispatchEvent(new PointerEvent('pointermove', { clientX: 206, clientY: 314 }))
    await show(false)
    expect(host.querySelector('bot-avatar')).toBeNull()
    await show(true)
    await load()
    expect(pointer).toHaveBeenCalledWith(expect.objectContaining({ clientX: 206, clientY: 314, bubbles: false }))
    await act(async () => root.render(null))
    pointer.mockClear()
    await render()
    expect(pointer).not.toHaveBeenCalled()
  } finally { await act(async () => root.unmount()) }
})

it('sizes the canvas from layout, keeping whole-pixel margins on small portraits across zoom and preview transitions', () => {
  let measure!: (width: number) => void
  vi.stubGlobal('ResizeObserver', class {
    constructor(private readonly callback: ResizeObserverCallback) {}
    observe(target: Element) {
      measure = width => this.callback([{ target, contentRect: new DOMRect(0, 0, width, width) } as ResizeObserverEntry], this as unknown as ResizeObserver)
    }
    disconnect() {}
  })
  vi.stubGlobal('devicePixelRatio', 2)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  // The built-in Rin rig has 10% bleed on either side. No image source or GPU is needed for layout.
  const player = document.createElement('bot-avatar')
  // A dialog mounts at scale(.96). Its final size must not depend on the opening frame.
  vi.spyOn(player, 'clientWidth', 'get').mockReturnValue(270)
  vi.spyOn(player, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 259.2, 259.2))
  document.body.append(player)
  cleanups.push(() => player.remove())
  const canvas = player.querySelector('canvas')!
  expect(canvas.width).toBe(648)
  measure(32)
  expect(canvas.width).toBe(64 + 2 * 6)
  expect(player.style.getPropertyValue('--bot-avatar-bleed')).toBe('3px')
  measure(12.5)
  expect(canvas.width).toBe(25 + 2 * 3)
  expect(player.style.getPropertyValue('--bot-avatar-bleed')).toBe('1.5px')
  vi.stubGlobal('devicePixelRatio', 1)
  window.dispatchEvent(new Event('resize'))
  expect(canvas.width).toBe(13 + 2)
  measure(64)
  expect(canvas.width).toBe(64 + 2 * 6)
  measure(88)
  expect(canvas.width).toBe(Math.round(88 * 1.2))
  expect(canvas.height).toBe(canvas.width)
  expect(player.style.getPropertyValue('--bot-avatar-bleed')).toMatch(/%$/)
})

it('uses posters if the native player cannot measure its surface', async () => {
  vi.stubGlobal('ResizeObserver', undefined)
  const host = document.createElement('div'), root = createRoot(host)
  try {
    await act(async () => root.render(h(BotAvatar, { id: 'rin', mode: 'list' })))
    expect(host.querySelector('[data-avatar-state="still"] img')).not.toBeNull()
    expect(host.querySelector('bot-avatar')).toBeNull()
  } finally { await act(async () => root.unmount()) }
})

it('only mounts visible players, shares observation and respects explicit and automatic pause', async () => {
  let dispatch!: IntersectionObserverCallback
  const observe = vi.fn(), unobserve = vi.fn(), disconnect = vi.fn()
  const createObserver = vi.fn(function (this: object, callback: IntersectionObserverCallback) {
    dispatch = callback
    return { observe, unobserve, disconnect }
  })
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('IntersectionObserver', createObserver)
  const media = Object.assign(new EventTarget(), { matches: false })
  vi.stubGlobal('matchMedia', () => media)
  const subscribe = vi.spyOn(media, 'addEventListener')
  const remove = vi.spyOn(media, 'removeEventListener')
  const host = document.createElement('div'), root = createRoot(host)
  try {
    await act(async () => root.render(h('div', null,
      h(BotAvatar, { id: 'ram', mode: 'list', state: 'waiting' }),
      h(BotAvatar, { id: 'rem', mode: 'focus', explicitPlay: true }),
      h(BotAvatar, { id: 'rin', playing: false }),
    )))
    const portraits = [...host.querySelectorAll('[data-bot-avatar]')]
    const poster = portraits[0].querySelector('img')
    expect(poster).not.toBeNull()
    const show = (index: number, inView: boolean) => act(async () => {
      dispatch([{ target: portraits[index], isIntersecting: inView, intersectionRatio: +inView } as IntersectionObserverEntry], createObserver.mock.results[0].value)
    })
    expect(host.querySelectorAll('bot-avatar')).toHaveLength(0)
    expect(createObserver).toHaveBeenCalledTimes(1)
    expect(subscribe).toHaveBeenCalledTimes(1)
    await show(0, true)
    await show(2, true)
    expect(host.querySelectorAll('bot-avatar')).toHaveLength(1)
    expect(portraits[0].getAttribute('data-avatar-state')).toBe('idle')
    expect(portraits[0].querySelector('svg')).toBeNull()
    await show(0, false)
    expect(portraits[0].querySelector('bot-avatar')).toBeNull()
    expect(portraits[0].querySelector('img')).toBe(poster)
    await show(0, true)
    await show(1, true)
    await act(async () => { media.matches = true; media.dispatchEvent(new Event('change')) })
    expect(portraits[0].querySelector('bot-avatar')).toBeNull()
    expect(portraits[1].querySelector('bot-avatar[track="page"]')).not.toBeNull()
    await act(async () => { vi.spyOn(document, 'hidden', 'get').mockReturnValue(true); document.dispatchEvent(new Event('visibilitychange')) })
    expect(host.querySelectorAll('bot-avatar')).toHaveLength(0)
  } finally { await act(async () => root.unmount()) }
  expect(remove).toHaveBeenCalledTimes(1)
  expect(unobserve).toHaveBeenCalledTimes(3)
  expect(disconnect).toHaveBeenCalledTimes(1)
})
