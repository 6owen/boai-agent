/*
 * [INPUT]: Open Bot Avatar animation bridge and a controllable frame scheduler.
 * [OUTPUT]: Native transitions, hair-family gradients and overlapping native actions and cancellable continuous playback.
 * [POS]: Focused regression for the native six-state adapter, without WebGL or a model.
 * [PROTOCOL]: Update this header and tests/.folder.md when changed.
 */
import { afterEach, expect, test, vi } from 'vitest'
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
  for (const id of ['rin', 'nadeshiko'] as const) {
    const frame = createAvatarMotion(id)
    frame(0, 'idle')
    frame(1000, 'working')
    expect(frame(3500, 'working').pose.ribbons).toBeGreaterThan(0)
    const gap = frame(6000, 'working')
    expect(gap.scene.back + gap.scene.front).toBe('')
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

test('ribbon recoloring preserves geometry and a multi-shade hair family for both characters', () => {
  const source = '<path d="M0 0L5 5" opacity="0.5"/><linearGradient><stop offset="0" stop-color="#000000"/><stop offset="0.5" stop-color="#808080"/><stop offset="1" stop-color="#ffffff"/></linearGradient>'
  const stripColors = (value: string) => value.replace(/stop-color="#[0-9a-f]{6}"/g, '')
  for (const id of ['rin', 'nadeshiko'] as const) {
    const colored = themeRibbons(source, id)
    expect(stripColors(colored)).toBe(stripColors(source))
    const frame = createAvatarMotion(id)
    frame(0, 'idle'); frame(1000, 'done')
    const { scene } = frame(2000, 'done')
    const colors = [...new Set([...((scene.back + scene.front).matchAll(/stop-color="(#[0-9a-f]{6})"/g))].map(match => match[1]))]
    expect(colors.length).toBeGreaterThanOrEqual(3)
    for (const hex of colors) {
      const [r, g, b] = [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16))
      if (id === 'rin') { expect(b).toBeGreaterThan(g); expect(g).toBeGreaterThan(r) }
      else { expect(r).toBeGreaterThan(b); expect(b).toBeGreaterThan(g) }
    }
  }
})

const clips = {
  nod: { tracks: { pitch: [[0, 0], [0.78, 0]] as [number, number][] } },
  shake: { tracks: { yaw: [[0, 0], [0.84, 0]] as [number, number][] } },
}

test('working overlays the original nod/shake channels and repeats without a serialized pause', async () => {
  const finished: (() => void)[] = []
  const play = vi.fn((_action: Parameters<typeof playCharacterActions>[2][string] | string) => new Promise<void>(resolve => finished.push(resolve)))
  const stop = playCharacterActions({ play, isConnected: true }, 'working', clips)
  const action = play.mock.calls[0][0] as Parameters<typeof playCharacterActions>[2][string]
  expect(action).toEqual({ tracks: { ...clips.nod.tracks, ...clips.shake.tracks } })
  expect(action.tracks.pitch).toBe(clips.nod.tracks.pitch)
  expect(action.tracks.yaw).toBe(clips.shake.tracks.yaw)
  finished.shift()!(); await Promise.resolve()
  expect(play).toHaveBeenCalledTimes(2)
  expect(play.mock.calls[1][0]).toBe(action)
  stop()
  expect(play).toHaveBeenLastCalledWith({ tracks: {} })
  finished.shift()!(); await Promise.resolve()
  expect(play).toHaveBeenCalledTimes(3)
})

test('done repeats the complete upstream happy action independently of the ribbon clock', async () => {
  const finished: (() => void)[] = []
  const play = vi.fn((_action: Parameters<typeof playCharacterActions>[2][string] | string) => new Promise<void>(resolve => finished.push(resolve)))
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
  const play = vi.fn((_action: Parameters<typeof playCharacterActions>[2][string] | string) => new Promise<void>(resolve => { finish = resolve }))
  const stop = playCharacterActions({ play, isConnected: false }, 'working', clips)
  stop(); finish(); await Promise.resolve()
  expect(play).toHaveBeenCalledTimes(1)
})
