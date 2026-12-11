/*
 * [INPUT]: Public six-state motion adapter and a controllable upstream player.
 * [OUTPUT]: Loops stop on replacement/unmount; terminal actions play once and rejection stops retrying.
 * [POS]: Focused lifecycle regression without WebGL or a model.
 * [PROTOCOL]: Update this header and tests/.folder.md when changed.
 */
import { afterEach, expect, test, vi } from 'vitest'
import { playAvatarState, stateActions } from '@boai/bot-avatar/motion'

afterEach(() => vi.useRealTimers())

test('a stale working completion cannot restart after a new state or unmount', async () => {
  vi.useFakeTimers()
  let finish!: () => void
  const play = vi.fn(() => new Promise<void>(resolve => { finish = resolve }))
  const stop = playAvatarState({ play }, 'working')
  const finishWorking = finish
  stop()
  finishWorking()
  await vi.runAllTimersAsync()
  expect(play).toHaveBeenCalledTimes(2)
  expect(play.mock.calls[0]).toEqual([stateActions.working])
})

test('ongoing activity repeats with a gap; completion only celebrates once', async () => {
  vi.useFakeTimers()
  const play = vi.fn(async () => {})
  const stop = playAvatarState({ play }, 'thinking')
  await vi.advanceTimersByTimeAsync(650)
  expect(play).toHaveBeenCalledTimes(3)
  stop()
  await vi.runAllTimersAsync()
  expect(play).toHaveBeenCalledTimes(4)
  play.mockClear()
  const stopDone = playAvatarState({ play }, 'done')
  await vi.advanceTimersByTimeAsync(10_000)
  expect(play).toHaveBeenCalledExactlyOnceWith('happy')
  stopDone()
})

test('an unavailable player does not produce an unhandled rejection or retry loop', async () => {
  vi.useFakeTimers()
  const play = vi.fn(async () => { throw new Error('unavailable') })
  const stop = playAvatarState({ play }, 'working')
  await vi.runAllTimersAsync()
  expect(play).toHaveBeenCalledTimes(1)
  stop()
})
