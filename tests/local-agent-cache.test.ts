/*
 * [INPUT]: Cache settings and a Pi RPC fixture behind the published ACP adapter.
 * [OUTPUT]: Native compaction and cancellation on the original Pi file.
 * [POS]: Local cache integration checks.
 * [PROTOCOL]: Update tests/.folder.md with behavior changes.
 */
import { afterEach, expect, it, vi } from 'vitest'
import { mkdtemp, rm, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { IdleCompaction } from '../packages/runtime/src/adapters/mastra/idle-compaction'
import { LocalAgentSettings } from '../packages/runtime/src/modules/backends/local-agent-preferences'
import { ProductStore } from '../packages/runtime/src/adapters/storage/product-store'
import { openAcpSession, type EmployeeAcp } from '../packages/runtime-plugins/src/mastra-acp'
import { piAcpOptions } from '../packages/runtime-plugins/src/pi'
import type { RuntimeServices } from '@boai/runtime-plugin-sdk'

afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs() })

it('shares TTL across Claude and Pi and persists model visibility per provider', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'boai-local-agent-prefs-'))
  const store = new ProductStore(join(dir, 'store.db'))
  await store.init()
  try {
    const prefs = new LocalAgentSettings(store)
    await prefs.change('pi', { kind: 'ttl', value: '1h' })
    await prefs.change('pi', { kind: 'models', models: ['p/m'], visible: false })
    expect(await new LocalAgentSettings(store).get('claude')).toEqual({ promptCacheTtl: '1h', compactBeforeExpiry: true, hiddenModels: [] })
    expect((await prefs.get('pi')).hiddenModels).toEqual(['p/m'])
    await prefs.change('pi', { kind: 'models', models: ['p/m'], visible: true })
    expect((await prefs.get('pi')).hiddenModels).toEqual([])
  } finally { await store.close(); await rm(dir, { recursive: true, force: true }) }
})

it('compacts an eligible idle topic once and cancels maintenance on new activity', async () => {
  vi.useFakeTimers()
  const work = vi.fn(async () => {})
  const idle = new IdleCompaction()
  idle.schedule('employee', 'short', 99_999, work)
  idle.schedule('employee', 'cancelled', 100_000, work)
  idle.schedule('employee', 'long', 100_000, work)
  await idle.cancel('employee', 'cancelled')
  await vi.advanceTimersByTimeAsync(54 * 60_000 - 1)
  expect(work).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  expect(work).toHaveBeenCalledOnce()
  await idle.cancel()
})

it('reopens the same Pi file and uses its native compact command over the published ACP adapter', async () => {
  const root = await mkdtemp(join(tmpdir(), 'boai-pi-cache-'))
  vi.stubEnv('HOME', root); vi.stubEnv('PI_CACHE_RETENTION', 'long')
  vi.stubEnv('BOAI_RUNTIME_PLUGIN_BUNDLE', resolve('packages/runtime-plugins/src'))
  const services: RuntimeServices = { launch: { cwd: root, privateHome: root, config: {}, args: [], runtime: 'node', executable: resolve('tests/fixtures/plugin-native.mjs') },
    signal: AbortSignal.timeout(20000), emit() {}, async action() { return {} }, async tool() { throw new Error('unexpected tool') } }
  const options = piAcpOptions(services.launch, process.env)
  let first: EmployeeAcp | undefined, second: EmployeeAcp | undefined
  try {
    first = await openAcpSession(services, options, { instructions: '', tools: [] })
    await first.submit({ requestId: 'first', text: JSON.stringify({ messages: [{ content: 'hello' }] }), images: [] })
    expect(first.compactableUsage()).toBe(110000)
    await first.closeSession()
    second = await openAcpSession(services, options, { instructions: '', tools: [], resumeRef: first.resumeRef })
    expect(second.sessionId).toBe(first.sessionId)
    await second.compact(services.signal)
    expect(JSON.parse(await readFile(join(root, 'compacted.jsonl'), 'utf8'))).toEqual({ id: first.sessionId, retention: 'long' })
  } finally { await first?.closeSession(); await second?.closeSession(); await rm(root, { recursive: true, force: true }) }
}, 30000)
