/*
 * [OUTPUT]: Claude sessions acknowledge only this request’s dispatched user row, independently of native output.
 * [INPUT]: Scripted Paseo receipts, native timeline rows and private daemon leases.
 * [OUTPUT]: Regression coverage for at-most-once sending, cursor recovery, scope identity and permissions.
 * [POS]: Session boundary tests complement real process tests in runtime-plugin-conversation.
 * [PROTOCOL]: Update this header and tests/.folder.md when the coverage changes.
 */
import { beforeEach, expect, test, vi } from 'vitest'
import type { PaseoAgentTimelineEvent } from '@getpaseo/client'
import type { RuntimeServices } from '@boai/runtime-plugin-sdk'
import { createPaseoSessionDriver } from '../packages/runtime-plugins/src/paseo'

const openDaemon = vi.hoisted(() => vi.fn())
vi.mock('../packages/runtime-plugins/src/paseo-daemon', () => ({ openPaseoDaemon: openDaemon }))

const epoch = 'current'
const sessionId = '4869caab-0455-4dd1-818a-f3d2d678c756'
const input = { requestId: 'message-id', text: 'current', images: [] }
const instructions = { instructions: 'staff role', tools: [] }

function setup(provider: 'acp' | 'claude' = 'acp') {
  let listener: ((event: PaseoAgentTimelineEvent) => void) | undefined
  const release = vi.fn()
  const snapshot = { id: sessionId, provider: 'boai-' + provider, cwd: '/work', status: 'idle', pendingPermissions: [], runtimeInfo: { model: 'verified' } }
  const rows: { seqStart: number; seqEnd: number; turnId?: string; item: { type: string; text: string; clientMessageId?: string; messageId?: string } }[] = []
  const timeline = {
    subscribe: vi.fn(subscriber => {
      listener = subscriber
      return Object.assign(() => {}, { ready: Promise.resolve(), release })
    }),
    refetch: vi.fn(async ({ direction, cursor }) => ({
      entries: direction === 'after' ? rows.filter(row => row.seqEnd > cursor.seq) : [],
      window: { nextSeq: rows.length + 1 }, epoch, hasNewer: false, gap: false,
    })),
  }
  const stream = (seq: number, text: string, deliver = true) => {
    const item = { type: 'assistant_message' as const, text }
    rows.push({ seqStart: seq, seqEnd: seq, item })
    const update = { seq, epoch, timestamp: '', agentId: sessionId, event: { provider: 'boai-acp', type: 'timeline' as const, item } }
    if (deliver) listener!(update)
    return update
  }
  const handle = {
    id: sessionId, timeline, refresh: vi.fn(async () => ({ agent: snapshot })),
    reload: vi.fn(async () => ({ agent: snapshot })), send: vi.fn(async () => {}), respondToPermission: vi.fn(async () => {}),
    waitForFinish: vi.fn(async (): Promise<unknown> => ({ status: 'idle', lastMessage: 'old assistant message' })),
  }
  const lease = { client: { agents: { ref: vi.fn(() => handle), create: vi.fn(async () => handle) } }, providerId: snapshot.provider,
    createDefaultSession: vi.fn(async () => sessionId), importSession: vi.fn(async () => sessionId),
    verifyAcpModel: vi.fn(async (_id, model) => { if (model !== 'verified') throw new Error('ACP未确认所选网关模型') }),
    publish: vi.fn(), stop: vi.fn(), close: vi.fn(), steer: vi.fn() }
  openDaemon.mockResolvedValue(lease)
  const services: RuntimeServices = {
    launch: { executable: 'agent', args: [], cwd: '/work', privateHome: '/private', config: {} },
    signal: new AbortController().signal, emit: vi.fn(), tool: vi.fn(), action: vi.fn(async () => ({ option: 'native-deny' })),
  }
  const driver = createPaseoSessionDriver(services, { provider, ...(provider === 'claude' ? { modelId: 'fixture' } : {}) })
  const user = (clientMessageId: string, turnId?: string, live = true, messageId = clientMessageId) => {
    const seq = rows.length + 1
    const item = { type: 'user_message' as const, text: input.text, clientMessageId, messageId }
    rows.push({ seqStart: seq, seqEnd: seq, item, turnId })
    if (live) listener!({ seq, epoch, timestamp: '', agentId: sessionId, event: { type: 'timeline', provider: 'claude', item, turnId } })
  }
  return { driver, services, handle, lease, stream, release, user, deliver: (event: PaseoAgentTimelineEvent) => listener!(event) }
}

beforeEach(() => openDaemon.mockReset())

test.each(['live', 'reconnected'])('reports Claude session submission from the exact dispatched prompt (%s)', async mode => {
  const { driver, services, handle, user, deliver } = setup('claude')
  const submitted = vi.fn(async () => {})
  await driver.openSession(instructions)
  handle.send.mockImplementation(async () => {
    user('other-request', 'older-turn')
    user(input.requestId) // Rejected attempts can also appear in the official history.
    deliver({ agentId: sessionId, timestamp: '', event: { type: 'turn_started', provider: 'claude', turnId: 'this-turn' } })
    user(input.requestId, 'this-turn', mode === 'live')
    deliver({ agentId: sessionId, subscriptionId: 'current', event: { type: 'subscription_restored' } })
  })
  try {
    // No assistant frame/permission/terminal event: a committed prompt alone must not acknowledge native execution.
    await expect(driver.submit(input, submitted)).rejects.toThrow('缺少本轮原生受理证据')
    expect(submitted).toHaveBeenCalledOnce()
    expect(services.emit).not.toHaveBeenCalled()
    expect(handle.send).toHaveBeenCalledOnce()
  } finally { await driver.closeSession() }
})

test.each(['rejected', 'cancelled'])('does not promote stale, turnless or %s Claude input into a session receipt', async end => {
  const { driver, services, handle, user, deliver } = setup('claude')
  const submitted = vi.fn(async () => {})
  await driver.openSession(instructions)
  handle.send.mockImplementation(async () => {
    deliver({ agentId: sessionId, timestamp: '', event: { type: 'turn_started', provider: 'claude', turnId: 'another-turn' } })
    user('previous-message', 'another-turn')
    user(input.requestId, 'another-turn', true, 'other-message')
    user(input.requestId)
    if (end === 'cancelled') {
      deliver({ agentId: sessionId, timestamp: '', event: { type: 'turn_canceled', provider: 'claude', reason: '取消' } })
      user(input.requestId, 'late-turn')
    }
  })
  try {
    await expect(driver.submit(input, submitted)).rejects.toThrow(end === 'cancelled' ? '取消' : '缺少本轮原生受理证据')
    expect(submitted).not.toHaveBeenCalled()
    expect(services.emit).not.toHaveBeenCalled()
  } finally { await driver.closeSession() }
})

test('restored subscriptions fill cursor gaps, stream each row once and send exactly one message', async () => {
  const { driver, services, handle, stream, release, deliver } = setup()
  await driver.openSession(instructions)
  handle.send.mockImplementation(async () => {
    const duplicate = stream(1, 'A')
    deliver(duplicate)
    stream(2, 'B', false)
    deliver({ agentId: sessionId, subscriptionId: 's', event: { type: 'subscription_restored' } })
    stream(3, 'C')
  })
  await expect(driver.submit(input)).resolves.toEqual({ text: 'ABC' })
  expect(handle.send).toHaveBeenCalledExactlyOnceWith('staff role\n\ncurrent', { activeTurnBehavior: 'queue', messageId: 'message-id', images: [] })
  expect(vi.mocked(services.emit).mock.calls.flat().flatMap(e => e.type === 'message.delta' ? [e.delta] : [])).toEqual(['A', 'B', 'C'])
  expect(vi.mocked(services.emit).mock.calls.flat().map(e => e.type)).toEqual(['input.accepted', 'message.delta', 'message.delta', 'message.delta', 'session.idle'])
  expect(release).toHaveBeenCalledOnce()
})

test('transport failure leaves an unacknowledged submit unknown and never resends it', async () => {
  const { driver, services, handle, release } = setup()
  await driver.openSession(instructions)
  handle.send.mockRejectedValue(new Error('transport disconnected before receipt'))
  await expect(driver.submit(input)).rejects.toThrow('before receipt')
  expect(handle.send).toHaveBeenCalledOnce()
  expect(services.emit).not.toHaveBeenCalled()
  expect(release).toHaveBeenCalledOnce()
})

test('legacy native handles import once and future opens reuse the saved Paseo scope', async () => {
  const { driver, lease } = setup()
  const opened = await driver.openSession({ ...instructions, resumeRef: 'legacy-thread' })
  const originalScope = openDaemon.mock.calls[0][0].scope
  expect(openDaemon.mock.calls[0][0].unpublished).toBe(true)
  expect(lease.publish).toHaveBeenCalledOnce()
  expect(lease.importSession).toHaveBeenCalledExactlyOnceWith('legacy-thread', '/work')
  await driver.closeSession()
  await expect(driver.openSession({ ...instructions, resumeRef: opened.resumeRef })).resolves.toEqual(opened)
  expect(openDaemon.mock.calls[1][0]).toMatchObject({ scope: originalScope, unpublished: false })
  expect(lease.publish).toHaveBeenCalledOnce()
  expect(lease.importSession).toHaveBeenCalledOnce()
  expect(lease.createDefaultSession).not.toHaveBeenCalled()
})

test('old assistant messages never become a tool-only turn result', async () => {
  const { driver, handle, deliver } = setup()
  await driver.openSession(instructions)
  handle.send.mockImplementation(async () => {
    deliver({ agentId: sessionId, timestamp: '', event: { type: 'turn_completed', provider: 'boai-acp' } })
  })
  expect(await driver.submit(input)).toEqual({ text: '' })
})

test('a pending permission uses the original native option and confirms resolution before idle', async () => {
  const { driver, services, handle } = setup()
  await driver.openSession(instructions)
  handle.waitForFinish.mockResolvedValueOnce({ status: 'permission', final: {
    id: sessionId, pendingPermissions: [{ id: 'request-1', name: 'Write', kind: 'tool', actions: [
      { id: 'native-deny', behavior: 'deny', label: 'Deny write' },
    ] }],
  } })
  await driver.submit(input)
  expect(handle.respondToPermission).toHaveBeenCalledExactlyOnceWith({
    requestId: 'request-1', response: { behavior: 'deny', selectedActionId: 'native-deny' },
  })
  expect(vi.mocked(services.emit).mock.calls.flat().map(e => e.type)).toEqual(['input.accepted', 'action.resumed', 'session.idle'])
})

test('gateway mismatch blocks delivery even if the caller selected the model in configuration', async () => {
  const { lease, services, handle } = setup()
  const driver = createPaseoSessionDriver(services, { provider: 'acp', modelId: 'unmatched', modelSource: { protocol: 'messages', modelId: 'unmatched' } })
  await expect(driver.openSession(instructions)).rejects.toThrow('未确认所选网关模型')
  expect(lease.close).toHaveBeenCalledOnce()
  expect(lease.publish).not.toHaveBeenCalled()
  expect(handle.send).not.toHaveBeenCalled()
})

test('irrecoverable timeline gaps end the originating turn without replaying its input', async () => {
  const { driver, handle } = setup()
  await driver.openSession(instructions)
  handle.send.mockImplementation(async () => {
    handle.timeline.refetch.mockResolvedValue({ entries: [], window: { nextSeq: 1 }, epoch, hasNewer: false, gap: true })
  })
  await expect(driver.submit(input)).rejects.toThrow('时间线已更换或缺失')
  expect(handle.send).toHaveBeenCalledOnce()
})

test('an idle snapshot without a native turn receipt cannot acknowledge the current input', async () => {
  const { driver, services } = setup()
  await driver.openSession(instructions)
  await expect(driver.submit(input)).rejects.toThrow('缺少本轮原生受理证据')
  expect(services.emit).not.toHaveBeenCalled()
})

test('read failures after provider acceptance can retry wait without resending the prompt', async () => {
  const { driver, handle, stream } = setup()
  await driver.openSession(instructions)
  handle.send.mockImplementation(async () => { stream(1, 'ok') })
  handle.waitForFinish.mockRejectedValueOnce(Object.assign(new Error('connection lost'), { code: 'DAEMON_CONNECTION_LOST' }))
  expect(await driver.submit(input)).toEqual({ text: 'ok' })
  expect(handle.waitForFinish).toHaveBeenCalledTimes(2)
  expect(handle.send).toHaveBeenCalledOnce()
})

test('a locally synthesized turn start followed by provider exit never acknowledges the user', async () => {
  const { driver, services, handle, deliver } = setup()
  await driver.openSession(instructions)
  handle.send.mockImplementation(async () => {
    deliver({ agentId: sessionId, timestamp: '', event: { type: 'turn_started', provider: 'boai-acp', turnId: 'local-id' } })
    deliver({ agentId: sessionId, timestamp: '', event: { type: 'turn_failed', provider: 'boai-acp', error: 'provider exited' } })
  })
  await expect(driver.submit(input)).rejects.toThrow('provider exited')
  expect(services.emit).not.toHaveBeenCalled()
})

test('a recovered projected entry whose old prefix changed cannot overwrite live output', async () => {
  const { driver, handle, stream } = setup()
  await driver.openSession(instructions)
  handle.send.mockImplementation(async () => {
    stream(1, 'first')
    handle.timeline.refetch.mockResolvedValue({ entries: [{ seqStart: 1, seqEnd: 2, item: { type: 'assistant_message', text: 'overwritten text' } }], window: { nextSeq: 3 }, epoch, hasNewer: false, gap: false })
  })
  await expect(driver.submit(input)).rejects.toThrow('缺少原事件')
  expect(handle.send).toHaveBeenCalledOnce()
})

test('a projected reconnect page emits only the missing suffix of the same native message', async () => {
  const { driver, handle, services, stream } = setup()
  await driver.openSession(instructions)
  handle.send.mockImplementation(async () => {
    stream(1, 'first')
    handle.timeline.refetch.mockResolvedValue({ entries: [{ seqStart: 1, seqEnd: 3, item: { type: 'assistant_message', text: 'first second third' } }], window: { nextSeq: 4 }, epoch, hasNewer: false, gap: false })
  })
  expect(await driver.submit(input)).toEqual({ text: 'first second third' })
  expect(vi.mocked(services.emit).mock.calls.flat().flatMap(e => e.type === 'message.delta' ? [e.delta] : [])).toEqual(['first', ' second third'])
})

test('concurrent opens acquire only one daemon and a concurrent close waits for that lease', async () => {
  const { driver, lease, services } = setup()
  let connected!: (value: typeof lease) => void
  openDaemon.mockReturnValue(new Promise(resolve => { connected = resolve }))
  const opening = driver.openSession(instructions)
  await expect(driver.openSession(instructions)).rejects.toThrow('会话已打开')
  const closed = driver.closeSession()
  connected(lease)
  await opening
  await closed
  expect(openDaemon).toHaveBeenCalledOnce()
  expect(lease.close).toHaveBeenCalledOnce()
  expect(services.emit).not.toHaveBeenCalled()
})
