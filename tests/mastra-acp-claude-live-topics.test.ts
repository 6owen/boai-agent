/*
 * [OUTPUT]: Idle exit, bounded retention and no deadline while a user turn runs.
 * [PROTOCOL]: Update Header and tests/.folder.md on change.
 * [INPUT]: A Claude topic and independent turn-scoped BOAI services.
 * [OUTPUT]: The hot official driver changes tool authority between turns and never retries a submission.
 * [POS]: Host lifecycle companion to the installed CLI process identity test.
 */
import { expect, it, vi } from 'vitest'
import type { RuntimeServices } from '@boai/runtime-plugin-sdk'
import { openAcpSession } from '@boai/runtime-plugins/mastra-acp'
import { AcpLiveTopics } from '../packages/runtime/src/adapters/mastra/live-topics'

vi.mock('@boai/runtime-plugins/mastra-acp', () => ({ openAcpSession: vi.fn() }))

function setup() {
  const topics = new AcpLiveTopics()
  const request = { runtime: 'claude', employeeId: 'employee', conversationId: 'topic', signature: 'verified', options: { configure: () => ({ command: 'claude' }) },
    input: { instructions: 'answer', tools: [], resumeRef: 'durable-ref' }, retain: true }
  const drivers = vi.mocked(openAcpSession)
  drivers.mockReset()
  drivers.mockImplementation(async () => ({
    connected: true, sessionId: 'agent', resumeRef: 'durable-ref', closeSession: vi.fn(async () => {}),
    compactableUsage: () => 0, compact: vi.fn(), models: [],
    finishTurn: async () => {},
    submit: vi.fn(async () => ({ text: 'done' })),
  }))
  const turn = () => {
    const controller = new AbortController()
    const tool = vi.fn(async () => ({ content: [] }))
    const services: RuntimeServices = { launch: { executable: 'claude', cwd: '/', privateHome: '/', args: [], config: {} },
      signal: controller.signal, emit: vi.fn(), tool, action: vi.fn() }
    return { services, abort: (reason: unknown) => controller.abort(reason), tool }
  }
  return { topics, request, drivers, turn }
}

it('reuses the open driver, routes work only to its active turn and rejects an overlapping send', async () => {
  const { topics, request, drivers, turn } = setup()
  const a = turn(), b = turn(), c = turn()
  const call = () => drivers.mock.calls[0][0].tool('publish', {}, 'call')
  await topics.use(request, a, async () => { await call(); return { text: 'first' } })
  await expect(call()).rejects.toThrow('没有活动运行')
  await topics.use(request, b, async () => {
    await expect(topics.use(request, c, vi.fn())).rejects.toThrow('活动运行')
    await call()
    return { text: 'second' }
  })
  expect(drivers).toHaveBeenCalledTimes(1)
  expect(a.tool).toHaveBeenCalledTimes(1)
  expect(b.tool).toHaveBeenCalledTimes(1)
  expect(c.tool).not.toHaveBeenCalled()
  await topics.closeConversation('topic')
  expect((await drivers.mock.results[0].value).closeSession).toHaveBeenCalledTimes(1)
})

it('closes stale configuration before opening, and drops the failed handle without repeating its work', async () => {
  const { topics, request, drivers, turn } = setup()
  await topics.use(request, turn(), async () => ({ text: 'first' }))
  const changed = { ...request, signature: 'changed' }
  const fail = vi.fn(async () => { throw new Error('unknown delivery') })
  await expect(topics.use(changed, turn(), fail)).rejects.toThrow('unknown delivery')
  expect(drivers).toHaveBeenCalledTimes(2)
  expect(fail).toHaveBeenCalledOnce()
  for (const built of drivers.mock.results) expect((await built.value).closeSession).toHaveBeenCalledOnce()
  await topics.use(changed, turn(), async () => ({ text: 'new request' }))
  expect(drivers).toHaveBeenCalledTimes(3)
  await topics.close()
  await expect(topics.use(changed, turn(), vi.fn())).rejects.toThrow('已关闭')
})

it('recovers a lost idle Query before sending the new message exactly once', async () => {
  const { topics, request, drivers, turn } = setup()
  await topics.use(request, turn(), async () => ({ text: 'first' }))
  const stale = (await drivers.mock.results[0].value)
  expect(topics.hasReference('employee', 'topic', 'durable-ref')).toBe(true)
  expect(topics.hasReference('another', 'topic', 'durable-ref')).toBe(false)
  expect(topics.hasReference('employee', 'another', 'durable-ref')).toBe(false)
  Object.assign(stale, { connected: false })
  expect(topics.hasReference('employee', 'topic', 'durable-ref')).toBe(false)
  const submit = vi.fn(async () => ({ text: 'second' }))
  await topics.use(request, turn(), submit)
  expect(drivers).toHaveBeenCalledTimes(2)
  expect(stale.closeSession).toHaveBeenCalledOnce()
  expect(drivers.mock.calls[1][2]).toEqual(request.input)
  expect(submit).toHaveBeenCalledOnce()
  await topics.close()
})

it('closing an employee topic aborts its active turn and releases its process', async () => {
  const { topics, request, drivers, turn } = setup()
  const pending = turn()
  let entered!: () => void
  const started = new Promise<void>(resolve => { entered = resolve })
  const running = topics.use(request, pending, async () => {
    entered()
    return new Promise<never>((_, reject) => {
      pending.services.signal.addEventListener('abort', () => reject(pending.services.signal.reason), { once: true })
    })
  })
  const cancelled = expect(running).rejects.toThrow('话题已关闭')
  await started
  await topics.closeEmployee('employee', 'topic')
  await cancelled
  expect((await drivers.mock.results[0].value).closeSession).toHaveBeenCalledOnce()
})

it.each([false, true])('expires only inactive topics and honors the one-hour cache (%s)', async extendedCache => {
  vi.useFakeTimers()
  const { topics, request, drivers, turn } = setup()
  try {
    const lifetime = (extendedCache ? 60 : 15) * 60_000
    const use = () => topics.use({ ...request, extendedCache }, turn(), async () => {
      await vi.advanceTimersByTimeAsync(2 * lifetime)
      expect((await drivers.mock.results[0].value).closeSession).not.toHaveBeenCalled()
    })
    await use()
    await vi.advanceTimersByTimeAsync(lifetime - 1)
    await use()
    expect(drivers).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(lifetime)
    expect((await drivers.mock.results[0].value).closeSession).toHaveBeenCalledOnce()
    expect(topics.hasReference('employee', 'topic', 'durable-ref')).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  } finally { await topics.close(); vi.useRealTimers() }
})

it('closes a dead idle connection immediately and ignores a late close from a replaced child', async () => {
  const { topics, request, drivers, turn } = setup()
  await topics.use(request, turn(), async () => {})
  const exit = drivers.mock.calls[0][3]!
  exit()
  await vi.waitFor(async () => expect((await drivers.mock.results[0].value).closeSession).toHaveBeenCalledOnce())
  await topics.use(request, turn(), async () => {})
  exit()
  expect(topics.hasReference('employee', 'topic', 'durable-ref')).toBe(true)
  await topics.close()
  expect((await drivers.mock.results[1].value).closeSession).toHaveBeenCalledOnce()
})
