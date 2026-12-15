/* The dashboard reads persisted history without counting a subscription allowance as token usage. */
import { afterEach, expect, it } from 'vitest'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ModelMetricCall } from '../packages/shared/src/domain/profile'
import { ProductStore } from '../packages/runtime/src/adapters/storage/product-store'
import { ProfileRepository } from '../packages/runtime/src/modules/profile/profile-repository'

let store: ProductStore | undefined
let root: string | undefined
afterEach(async () => { await store?.close(); if (root) await rm(root, { recursive: true, force: true }) })
async function setup() {
  root = await mkdtemp(join(tmpdir(), 'boai-usage-report-'))
  store = new ProductStore(join(root, 'boai.sqlite'))
  await store.init()
  return store
}
const today = new Date()
function ago(days: number) { return new Date(today.getFullYear(), today.getMonth(), today.getDate() - days, 9).toISOString() }

it('groups known costs, cached tokens and messages once across providers, days, models and employees', async () => {
  const db = await setup()
  const createdAt = ago(1)
  const run = (id: string, agentId: string, extra = {}) => ({ collection: 'runs', id,
    value: { id, agentId, agentName: agentId, conversationId: 'group', triggerMessageId: 'user', createdAt, ...extra } })
  const message = (id: string, senderType: string, senderId: string, status = 'completed') => ({
    collection: 'messages', id, value: { id, conversationId: 'group', senderType, senderId, createdAt, status } })
  const receipt = (collection: string, runId: string, totalTokens: number, extra = {}) => ({ collection, id: runId,
    value: { id: runId, runId, usage: { totalTokens }, ...extra } })
  await db.write([
    run('api', 'writer', { usage: { totalTokens: 999 }, messageId: 'reply' }),
    run('legacy', 'viewer', { createdAt: ago(10) }), run('unmetered', 'writer', { backend: { kind: 'codex-local' } }),
    run('expired', 'viewer', { createdAt: ago(40), usage: { totalTokens: 500 } }),
    { collection: 'snapshots', id: 'api', value: { connection: { providerPreset: 'deepseek' } } },
    message('user', 'user', 'user'), message('auto', 'user', 'scheduler'),
    message('reply', 'agent', 'writer'), message('failed', 'agent', 'viewer', 'failed'),
    receipt('profileModelCalls', 'api', 600), receipt('profileModelCalls', 'legacy', 50),
    receipt('budgetModelCalls', 'legacy', 80, { settledAt: createdAt }),
    receipt('profileModelCalls', 'unmetered', 1000, { callUnit: 'external-turn', usageComplete: false }),
  ])
  const call: ModelMetricCall = { id: 'span', runId: 'api', conversationId: 'group', phase: 'model',
    startedAt: createdAt, model: 'deepseek-chat', provider: 'compatible', cacheReadTokens: 65, cacheWriteTokens: 5,
    usage: { inputTokens: 100, outputTokens: 20 }, costs: [{ currency: 'USD', amount: 0.03 }], costComplete: true }
  const repo = new ProfileRepository(db, async () => [call, { ...call, runId: 'deleted' }])
  const report = await repo.usageReport({ days: 30 })
  expect(report.days).toHaveLength(30)
  expect(report.totals).toMatchObject({ sessions: 1, userMessages: 1, assistantMessages: 1, tokens: 135, processedTokens: 200,
    cost: 0.03, cached: 65, cacheWrite: 5, uncachedInput: 30, cacheHitRate: 0.65 })
  expect(report.providers).toContainEqual({ provider: 'ChatGPT', tokens: null, cost: null, missingCost: 1, missingTokens: 1 })
  expect(report.providers).toContainEqual({ provider: 'deepseek', tokens: 55, cost: 0.03, missingCost: 0, missingTokens: 0 })
  expect(report.models).toContainEqual({ provider: 'deepseek', model: call.model, tokens: 55, cost: 0.03 })
  expect(report.employees).toContainEqual({ id: 'viewer', name: 'viewer', tokens: 80, cost: null })
  expect(report.days.filter(day => day.tokens !== null).map(day => day.tokens)).toEqual([80, 55])
  expect((await repo.usageReport({ days: 7, agentId: 'writer' })).totals).toMatchObject({ tokens: 55, sessions: 1, userMessages: 1, assistantMessages: 1 })
  expect((await repo.usageReport({ days: 7, agentId: 'viewer' })).totals).toMatchObject({ tokens: null, sessions: 0, userMessages: 0, assistantMessages: 0 })
})

it('keeps zero, partial USD estimates and unknown or foreign prices distinct', async () => {
  const db = await setup()
  const createdAt = ago(0)
  await db.write([{ collection: 'runs', id: 'api', value: { id: 'api', agentId: 'a', conversationId: 'c', createdAt } }])
  const base: ModelMetricCall = { id: 'first', conversationId: 'c', runId: 'api', startedAt: createdAt, phase: 'model',
    usage: { totalTokens: 0 }, costs: [{ currency: 'USD', amount: 0 }], costComplete: true }
  const repo = new ProfileRepository(db, async () => [base, { ...base, id: 'second', costs: [{ currency: 'EUR', amount: 10 }] },
    { ...base, id: 'third', provider: 'partial', usage: {}, costs: [{ currency: 'USD', amount: 0.01 }], costComplete: false }])
  const report = await repo.usageReport({ days: 7 })
  expect(report.totals).toMatchObject({ tokens: 0, cost: 0.01, cacheHitRate: null })
  expect(report.providers.find(row => row.provider === '未知服务商')).toMatchObject({ tokens: 0, cost: 0, missingCost: 1 })
  expect(report.providers.find(row => row.provider === 'partial')).toMatchObject({ tokens: null, cost: 0.01, missingCost: 1 })
})

it('projects a saved Pi session from SQLite and prefers a complete official reading over the same generation', async () => {
  const db = await setup()
  const createdAt = ago(1), sessionId = '12345678-90ab-4def-9234-567890123456'
  const folder = join(root!, 'agents/a/workspace/sessions/c/.plugin-15.boai.runtime.pi-2.pi-private/sessions')
  await mkdir(folder, { recursive: true })
  await writeFile(join(folder, 'time_' + sessionId + '.jsonl'), [
    { type: 'session', id: sessionId }, { type: 'message', id: 'generation', timestamp: createdAt, message: {
      role: 'assistant', model: 'chosen', provider: 'deepseek', usage: { input: 11, output: 4, cacheRead: 7, cacheWrite: 0, cost: { total: 0.02 } } } },
  ].map(row => JSON.stringify(row)).join('\n'))
  await db.write([{ collection: 'runs', id: 'pi', value: { id: 'pi', agentId: 'a', conversationId: 'c', createdAt,
    finishedAt: createdAt, usage: { totalTokens: 22 }, backend: { kind: 'runtime-plugin', pluginId: 'boai.runtime.pi', providerId: 'pi', sessionId } } }])
  const metric: ModelMetricCall = { id: 'span', runId: 'pi', conversationId: 'c', startedAt: createdAt, phase: 'model', usage: { inputTokens: 18 }, costs: [] }
  const report = () => new ProfileRepository(db, async () => [metric]).usageReport({ days: 7 })
  expect((await report()).providers).toEqual([{ provider: 'deepseek', tokens: 15, cost: 0.02, missingCost: 0, missingTokens: 0 }])
  metric.usage.outputTokens = 6
  expect((await report()).totals).toMatchObject({ processedTokens: 24, input: 18, output: 6 })
})
