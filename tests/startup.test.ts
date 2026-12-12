/*
 * [INPUT]: 隔离数据目录、真实 SQLite 和调度器、本地模拟 Electron 事件。
 * [OUTPUT]: 约束启动恢复、分批保留历史原文与顺序、按会话索引、引擎并发初始化及重试、时钟和 preload 订阅生命周期。
 * [POS]: 启动合同回归，不打开窗口、不调用模型。
 * [PROTOCOL]: 修改时同步 Header 和 tests/.folder.md。
 */
import { EventEmitter } from 'node:events'
import { mkdtemp, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { ProductStore } from '../packages/runtime/src/adapters/storage/product-store'
import { startOwnedRuntime } from '../packages/runtime/src/bootstrap'
import { AgentBehaviorService } from '../packages/runtime/src/modules/automations/agent-behaviors'
import type { AutomationService } from '../packages/runtime/src/modules/automations/automation-service'
import { NativeSchedules } from '../packages/runtime/src/modules/automations/native-schedules'
import { ConversationRecords, MessageRecords, StoredMessage } from '../packages/runtime/src/modules/conversations/records'
import { AppService } from '../packages/runtime/src/service'
import type { DesktopApi } from '../packages/shared/src/ipc'

const dispose: Array<() => Promise<void>> = []
afterEach(async () => {
  for (const close of dispose.splice(0).reverse()) await close()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.doUnmock('electron')
  vi.doUnmock('../packages/runtime/src/adapters/mastra/engine')
})

async function fixture() {
  const dataPath = await mkdtemp(join(tmpdir(), 'boai-startup-'))
  dispose.push(() => rm(dataPath, { recursive: true, force: true }))
  const emit = vi.fn(), run = vi.fn(async () => {})
  const service = new AppService({
    dataPath, emit, engine: { run, test: async () => '' },
    secrets: { get: async () => undefined, set: async () => {}, delete: async () => {} },
  })
  dispose.push(() => service.close())
  const { store, automations } = service as unknown as { store: ProductStore; automations: AutomationService }
  return { service, dataPath, store, automations, emit, run }
}

it('keeps an idle owner cold and shares one retryable engine between concurrent callers', async () => {
  const dataPath = await mkdtemp(join(tmpdir(), 'boai-lazy-engine-'))
  dispose.push(() => rm(dataPath, { recursive: true, force: true }))
  const construct = vi.fn().mockImplementationOnce(() => { throw new Error('not ready') })
  const closeMemory = vi.fn(), modelMetrics = vi.fn(async (ids: string[]) => ids)
  const load = vi.fn(() => ({
    MastraEngine: class {
      constructor(options: unknown) { construct(options) }
      modelMetrics = modelMetrics
      closeMemory = closeMemory
    },
  }))
  vi.doMock('../packages/runtime/src/adapters/mastra/engine', load)
  const open = async () => {
    const runtime = await startOwnedRuntime({
      dataPath, emit: () => {}, skillDiscovery: { homeDir: dataPath },
      secrets: { get: async () => undefined, set: async () => {}, delete: async () => {} },
    })
    dispose.push(runtime.close)
    return runtime
  }
  const idle = await open()
  await idle.service.handle('snapshot', undefined)
  await idle.close()
  expect(load).not.toHaveBeenCalled()
  const { service, close, owner } = await open()
  const metrics = service['options'].engine.modelMetrics!
  expect(construct).not.toHaveBeenCalled()
  const failed = await Promise.allSettled([metrics(['one']), metrics(['two'])])
  expect(failed.map(result => result.status)).toEqual(['rejected', 'rejected'])
  expect(construct).toHaveBeenCalledTimes(1)
  await expect(Promise.all([metrics(['one']), metrics(['two'])])).resolves.toEqual([['one'], ['two']])
  expect(construct).toHaveBeenCalledTimes(2)
  expect(construct).toHaveBeenLastCalledWith({ memoryPath: join(owner.dataPath, 'memory', 'bobo-mastra.db') })
  expect(modelMetrics).toHaveBeenCalledTimes(2)
  await Promise.all([close(), close()])
  expect(closeMemory).toHaveBeenCalledTimes(1)
})

it('keeps per-room order and removes overwritten, moved and cleared records from the secondary index', () => {
  const records = new ConversationRecords<{ conversationId: string; value: number }>()
  const a = { conversationId: 'a', value: 1 }, b = { conversationId: 'b', value: 2 }
  records.set('1', a).set('2', b).set('3', a)
  const edited = { ...a, value: 3 }
  records.set('1', edited)
  expect(records.forConversation('a')).toEqual([edited, a])
  expect(records.forConversation('a')[0]).toBe(records.get('1'))
  records.set('1', b)
  expect(records.forConversation('a')).toEqual([a])
  expect(records.forConversation('b')).toHaveLength(2)
  expect(records.delete('3')).toBe(true)
  expect(records.delete('3')).toBe(false)
  expect(records.forConversation('a')).toEqual([])
  records.clear()
  expect(records.forConversation('b')).toEqual([])
  expect(records.size).toBe(0)
})

it('keeps a stable snapshot across batches and reads only the heads and recovery candidates before opening a room', async () => {
  const root = await mkdtemp(join(tmpdir(), 'boai-initial-history-'))
  dispose.push(() => rm(root, { recursive: true, force: true }))
  const store = new ProductStore(join(root, 'boai.sqlite'))
  await store.init()
  dispose.push(() => store.close())
  const values = Array.from({ length: 298 }, (_, i) => ({
    id: 'm-' + (500 - i), conversationId: i % 2 ? 'b' : 'a', sequence: Math.floor(i / 4) % 39,
    senderType: 'user', status: i === 124 ? 'streaming' : 'completed',
    ...(i === 258 ? { nativeSteering: { delivery: 'accepted' } } : {}),
    content: `\n"\u001e 你好🌐 ${i}\u0000`,
  }))
  await store.write(values.map(value => ({ collection: 'messages', id: value.id, value })))
  const read = vi.spyOn(StoredMessage.prototype, 'read')
  const { entries, pending } = await store.loadInitialMessages()
  expect(pending).toEqual([values[124], values[258]])
  const records = new MessageRecords()
  for (const message of entries) records.set(message.id, message)
  expect(read).toHaveBeenCalledTimes(2)
  const history = (id: string) => values.filter(v => v.conversationId === id).sort((a, b) => a.sequence - b.sequence)
  expect(records.lastSequence('a')).toBe(38)
  expect(records.lastSequence('empty')).toBe(0)
  expect([...records.heads()]).toEqual([history('a').at(-1), history('b').at(-1)])
  expect(read).toHaveBeenCalledTimes(4)
  await store.write([{ collection: 'messages', id: values[5].id, value: { ...values[5], content: 'later' } }])
  expect(records.history('b')).toEqual(history('b'))
  expect(records.history('a')).toEqual(history('a'))
  expect([...records.values()]).toEqual(values)
  expect(records.get(values[124].id)).toBe(pending[0])
  const item = records.get(values[10].id)!
  records.set(item.id, { ...item, conversationId: 'b', sequence: 90 })
  expect(records.history('a')).not.toContain(item)
  expect(records.lastSequence('b')).toBe(90)
  expect(records.delete(item.id)).toBe(true)
  expect(records.lastSequence('b')).toBe(38)
})

it('recovers unacknowledged inputs and streaming replies in one pass, without replaying delivered messages', async () => {
  const { service, dataPath, store, run } = await fixture()
  const before = new ProductStore(join(dataPath, 'boai.sqlite'))
  await before.init()
  const messages = [
    { id: 'input', status: 'completed', nativeSteering: { runId: 'r', turnId: 't', delivery: 'accepted' } },
    { id: 'reply', status: 'streaming' },
    { id: 'done', status: 'completed', nativeSteering: { runId: 'r', turnId: 't', delivery: 'submitted' } },
  ]
  await before.write(messages.map(value => ({ collection: 'messages', id: value.id, value: { ...value, conversationId: 'room' } })))
  await before.close()
  await service.init()
  expect(await store.get('messages', 'input')).toMatchObject({ status: 'failed', nativeSteering: { runId: 'r', turnId: 't', delivery: 'unknown' } })
  expect(await store.get('messages', 'reply')).toMatchObject({ status: 'interrupted' })
  expect(await store.get('messages', 'done')).toMatchObject(messages[2])
  expect(run).not.toHaveBeenCalled()
})

it('starts the personality clock after the first snapshot without requesting a second global refresh', async () => {
  const { service, emit } = await fixture()
  vi.spyOn(AgentBehaviorService.prototype, 'hasSchedules').mockResolvedValue(true)
  const start = vi.spyOn(NativeSchedules.prototype, 'start')
  await service.init()
  await service.handle('snapshot', undefined)
  expect(start).not.toHaveBeenCalled()
  emit.mockClear()
  await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(1), { timeout: 5000 })
  await start.mock.results[0].value
  expect(emit).not.toHaveBeenCalledWith({ type: 'changed' })
})

it('flushes a pending personality clock before backup and resumes the same scheduler', async () => {
  const { service, dataPath, automations } = await fixture()
  vi.spyOn(AgentBehaviorService.prototype, 'hasSchedules').mockResolvedValue(true)
  const init = vi.spyOn(NativeSchedules.prototype, 'init')
  await service.init()
  await automations.beforeBackup()
  expect(init).toHaveBeenCalledTimes(1)
  const copy = await mkdtemp(join(dataPath, 'snapshot-'))
  await automations.backup(copy)
  expect((await stat(join(copy, 'automation-mastra.sqlite'))).size).toBeGreaterThan(0)
  await automations.afterBackup()
  expect(init).toHaveBeenCalledTimes(1)
})

it('cancels deferred work on immediate shutdown', async () => {
  const { service } = await fixture()
  vi.spyOn(AgentBehaviorService.prototype, 'hasSchedules').mockResolvedValue(true)
  const init = vi.spyOn(NativeSchedules.prototype, 'init')
  await service.init()
  await service.close()
  await new Promise(resolve => setTimeout(resolve, 350))
  expect(init).not.toHaveBeenCalled()
})

it('shares one preload listener, preserves duplicate registrations and isolates subscriber failures', async () => {
  const events = Object.assign(new EventEmitter(), { sendSync: vi.fn() })
  let api!: DesktopApi
  vi.doMock('electron', () => ({
    ipcRenderer: events, webUtils: {}, contextBridge: { exposeInMainWorld: (_: string, bridge: DesktopApi) => { api = bridge } },
  }))
  const report = vi.fn()
  vi.stubGlobal('reportError', report)
  await import('../apps/electron/src/preload/index')
  const listener = vi.fn(), failure = new Error('fixture')
  const stop = api.subscribe(() => { throw failure })
  const first = api.subscribe(listener), second = api.subscribe(listener)
  const extra = Array.from({ length: 20 }, () => api.subscribe(vi.fn()))
  expect(events.listenerCount('boai:event')).toBe(1)
  events.emit('boai:event', {}, { type: 'changed' })
  expect(report).toHaveBeenCalledWith(failure)
  expect(listener).toHaveBeenCalledTimes(2)
  stop(); first(); first()
  events.emit('boai:event', {}, { type: 'changed' })
  expect(listener).toHaveBeenCalledTimes(3)
  second()
  for (const unsubscribe of extra) unsubscribe()
  events.emit('boai:event', {}, { type: 'changed' })
  expect(listener).toHaveBeenCalledTimes(3)
})
