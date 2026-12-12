/*
 * [INPUT]: All four avatar identities, the native animation bridge and a controllable frame scheduler.
 * [OUTPUT]: Transitions and idle frame release, hair-family gradients, native gestures and three-second ribbons.
 * [POS]: Focused regression for the native six-state adapter, without WebGL or a model.
 * [PROTOCOL]: Update this header and tests/.folder.md when changed.
 */
import { afterEach, expect, test, vi } from 'vitest'
import { botAvatarPresets } from '@boai/bot-avatar'
import { createAvatarMotion, playCharacterActions, startAvatarMotion } from '@boai/bot-avatar/motion'
import { themeRibbons } from '../packages/bot-avatar/src/theme'

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

test('unmount cancels the frame and a late callback cannot restart the animation', () => {
  let scheduled!: FrameRequestCallback
  const request = vi.fn((callback: FrameRequestCallback) => { scheduled = callback; return 1 })
  const cancel = vi.fn()
  vi.stubGlobal('requestAnimationFrame', request)
  vi.stubGlobal('cancelAnimationFrame', cancel)
  const draw = vi.fn()
  const stop = startAvatarMotion(draw)
  expect(draw).toHaveBeenCalledTimes(1)
  scheduled(16)
  expect(draw).toHaveBeenCalledTimes(2)
  stop()
  scheduled(32)
  expect(cancel).toHaveBeenCalledWith(1)
  expect(draw).toHaveBeenCalledTimes(2)
  expect(request).toHaveBeenCalledTimes(2)
})

test('idle lets the symbol transition finish and then stops scheduling effect frames', () => {
  const frame = createAvatarMotion('rin')
  const pending: FrameRequestCallback[] = []
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => pending.push(callback))
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  frame(0, 'thinking')
  expect(frame(800, 'thinking').scene.body).toBe(0)
  let now = 840
  const stop = startAvatarMotion(() => frame(now, 'idle').moving)
  expect(pending).toHaveLength(1)
  now = 1740
  pending.shift()!(now)
  expect(frame(now, 'idle').scene.body).toBe(1)
  expect(pending).toHaveLength(0)
  stop()
})

test('the original marks replace the character and transition back to the waiting face', () => {
  const frame = createAvatarMotion('rin')
  frame(0, 'idle')
  expect(frame(1000, 'thinking').scene.body).toBe(1)
  const thinking = frame(1800, 'thinking')
  expect(thinking.scene.body).toBe(0)
  expect(thinking.scene.front.match(/<path /g)).toHaveLength(3)
  frame(2000, 'blocked')
  const blocked = frame(2800, 'blocked')
  expect(blocked.scene.body).toBe(0)
  expect(blocked.scene.front.match(/<path /g)).toHaveLength(2)
  frame(3000, 'waiting')
  const waiting = frame(3800, 'waiting')
  expect(waiting.scene.body).toBe(1)
  expect(waiting.scene.front).toBe('')
  expect(waiting.pose.eyes.slit).toBe(1)
})

test('work uses periodic native sweeps and done uses the original cage then rests', () => {
  for (const { id } of botAvatarPresets) {
    const frame = createAvatarMotion(id)
    frame(0, 'idle')
    frame(1000, 'working')
    const work = Array.from({ length: 30 }, (_, i) => frame(1100 + i * 100, 'working'))
    expect(work.some(({ pose }) => pose.ribbons > 0)).toBe(true)
    expect(work.some(({ scene }) => scene.back + scene.front === '')).toBe(true)
    frame(6500, 'done')
    const done = frame(7500, 'done')
    expect(done.pose.cage).toBe(1)
    expect(done.scene.back).toContain('<path')
    expect(done.scene.front).toContain('<path')
    expect(frame(11500, 'done').pose.ribbons).toBe(0)
    expect(frame(14000, 'done').pose.ribbons).toBeGreaterThan(0)
  }
})

test('mounting an already completed avatar follows the upstream resting start', () => {
  const frame = createAvatarMotion('rin')(0, 'done')
  expect(frame.pose.ribbons).toBe(0)
  expect(frame.scene.body).toBe(1)
})

test('ribbon recoloring preserves geometry and a multi-shade hair family for every character', () => {
  const source = '<path d="M0 0L5 5" opacity="0.5"/><linearGradient><stop offset="0" stop-color="#000000"/><stop offset="0.5" stop-color="#808080"/><stop offset="1" stop-color="#ffffff"/></linearGradient>'
  const stripColors = (value: string) => value.replace(/stop-color="#[0-9a-f]{6}"/g, '')
  for (const { id } of botAvatarPresets) {
    const colored = themeRibbons(source, id)
    expect(stripColors(colored)).toBe(stripColors(source))
    const frame = createAvatarMotion(id)
    frame(0, 'idle'); frame(1000, 'done')
    const { scene } = frame(2000, 'done')
    const colors = [...new Set([...((scene.back + scene.front).matchAll(/stop-color="(#[0-9a-f]{6})"/g))].map(match => match[1]))]
    expect(colors.length).toBeGreaterThanOrEqual(3)
    for (const hex of colors) {
      const [r, g, b] = [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16))
      if (id === 'rin' || id === 'rem') { expect(b).toBeGreaterThan(g); expect(g).toBeGreaterThan(r) }
      else { expect(r).toBeGreaterThan(b); expect(b).toBeGreaterThan(g) }
    }
  }
})

const clips = {
  nod: { tracks: { pitch: [[0, 0], [0.78, 0]] as [number, number][] } },
  happy: { tracks: {
    y: [[0.08, 0], [0.24, 0.045], [0.7, 0]] as [number, number][], sy: [[0, 0], [0.08, -0.06], [0.9, 0]] as [number, number][],
    lid: [[0, 'from'], [0.09, 0], [1.62, 'base']] as [number, number | 'from' | 'base'][],
    bend: [[0.06, 'from'], [0.22, 1], [1.45, 'base']] as [number, number | 'from' | 'base'][],
  } },
}

test('working ribbons repeat every three seconds while each native sweep keeps its full duration', () => {
  for (const { id } of botAvatarPresets) {
    const frame = createAvatarMotion(id)
    const starts: number[] = [], durations: number[] = []
    let visible = false
    for (let now = 0; now <= 12000; now += 50) {
      const next = frame(now, 'working').pose.ribbons > 0
      if (next && !visible) starts.push(now)
      if (!next && visible) durations.push(now - starts[starts.length - 1])
      visible = next
    }
    expect(starts).toHaveLength(4)
    expect(starts.slice(1).map((start, i) => start - starts[i])).toEqual([3000, 3000, 3000])
    expect(durations).toHaveLength(4)
    for (const duration of durations) { expect(duration).toBeGreaterThanOrEqual(1450); expect(duration).toBeLessThanOrEqual(1500) }
  }
})

test('working reuses native nod/jump/eye tracks then rests, and cancellation clears the pending action', async () => {
  vi.useFakeTimers()
  const finished: (() => void)[] = []
  const play = vi.fn((_action: unknown) => new Promise<void>(resolve => finished.push(resolve)))
  const stop = playCharacterActions({ play, isConnected: true }, 'working', clips)
  expect(play).toHaveBeenCalledTimes(1)
  const action = play.mock.calls[0][0] as Parameters<typeof playCharacterActions>[2][string]
  expect(action.tracks).toEqual({ pitch: clips.nod.tracks.pitch, ...clips.happy.tracks })
  expect(action.tracks.pitch).toBe(clips.nod.tracks.pitch)
  expect(action.tracks.y).toBe(clips.happy.tracks.y)
  expect(action.tracks.sy).toBe(clips.happy.tracks.sy)
  expect(action.tracks.lid).toBe(clips.happy.tracks.lid)
  expect(action.tracks.bend).toBe(clips.happy.tracks.bend)
  finished.shift()!(); await Promise.resolve()
  await vi.advanceTimersByTimeAsync(5999)
  expect(play).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(1)
  expect(play).toHaveBeenCalledTimes(2)
  expect(play).toHaveBeenLastCalledWith(action)
  finished.shift()!(); await Promise.resolve()
  stop()
  expect(play).toHaveBeenLastCalledWith({ tracks: {} })
  await vi.advanceTimersByTimeAsync(12000)
  expect(play).toHaveBeenCalledTimes(3)
})

test('done repeats the complete upstream happy action independently of the ribbon clock', async () => {
  const finished: (() => void)[] = []
  const play = vi.fn((_action: unknown) => new Promise<void>(resolve => finished.push(resolve)))
  const stop = playCharacterActions({ play, isConnected: true }, 'done', clips)
  expect(play).toHaveBeenLastCalledWith('happy')
  for (let i = 0; i < 3; i++) { finished.shift()!(); await Promise.resolve() }
  expect(play).toHaveBeenCalledTimes(4)
  expect(play).toHaveBeenLastCalledWith('happy')
  stop()
  finished.shift()!(); await Promise.resolve()
  expect(play).toHaveBeenCalledTimes(5)
})

test('a removed player cannot restart gestures when its action finishes late', async () => {
  let finish!: () => void
  const play = vi.fn((_action: unknown) => new Promise<void>(resolve => { finish = resolve }))
  const stop = playCharacterActions({ play, isConnected: false }, 'working', clips)
  stop(); finish(); await Promise.resolve()
  expect(play).toHaveBeenCalledTimes(1)
})
