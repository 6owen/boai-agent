import { afterEach, expect, it, vi } from 'vitest'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { nativeReportMetrics } from '../packages/runtime/src/modules/profile/native-report-metrics'
import type { ReportRun } from '../packages/runtime/src/modules/profile/usage-report'

const sessionId = '12345678-9012-4234-9234-567890123456'
const day = '2026-12-10T01:00:'
let root: string
async function save(path: string, lines: unknown[]) {
  root = await mkdtemp(join(tmpdir(), 'native-meter-'))
  const file = join(root, path)
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, lines.map(line => JSON.stringify(line)).join('\n') + '\n{"partial":')
}
afterEach(async () => { vi.unstubAllEnvs(); if (root) await rm(root, { recursive: true, force: true }) })
function runs(kind: 'pi' | 'claude' | 'codex'): ReportRun[] {
  return ['01', '06'].map((start, i) => ({ id: 'r' + i, agentId: 'a', agentName: 'A', conversationId: 'c', date: day + start + 'Z',
    native: { kind, sessionId, finishedAt: day + (i ? '09' : '04') + 'Z', codexHome: null, existingLogin: true },
    model: null, provider: 'runtime', usage: null }))
}
it('recovers Pi per-request numbers and reported USD, scoped to the original employee and time window', async () => {
  const line = (sec: string, usd?: number) => ({ id: sec, type: 'message', timestamp: day + sec + 'Z', message: {
    role: 'assistant', model: 'deepseek', provider: 'deepseek', usage: { input: 12, output: 3, cacheRead: 30, cacheWrite: 5, cost: { total: usd } } } })
  await save('agents/a/workspace/sessions/c/.plugin-15.boai.runtime.pi-2.pi-private/sessions/time_' + sessionId + '.jsonl',
    [{ type: 'session', id: sessionId }, line('02', 0.125), line('02', 0.125), line('05', 42), line('08', 0)])
  const input = [...runs('pi'), { ...runs('pi')[0]!, agentId: 'unrelated' }]
  const calls = await nativeReportMetrics(root, input)
  expect(calls.map(c => [c.runId, c.provider, c.usage.totalTokens, c.cacheReadTokens, c.costs])).toEqual([
    ['r0', 'deepseek', 50, 30, [{ currency: 'USD', amount: 0.125 }]], ['r1', 'deepseek', 50, 30, []]])
  expect(await nativeReportMetrics(root, input)).toEqual(calls)
})
it('takes the final usage of repeated Claude assistant blocks, ignoring other sessions and synthetic messages', async () => {
  const frame = (output: number) => ({ type: 'assistant', sessionId, timestamp: day + '02Z', message: { role: 'assistant', id: 'msg1',
    model: 'claude', usage: { input_tokens: 10, cache_read_input_tokens: 40, cache_creation_input_tokens: 5, output_tokens: output } } })
  await save('.claude/projects/custom-project/' + sessionId + '.jsonl', [frame(1), frame(12), { ...frame(999), sessionId: 'other' },
    { ...frame(12), timestamp: day + '08Z' },
    { ...frame(1000), message: { ...frame(1000).message, model: '<synthetic>' } }])
  vi.stubEnv('CLAUDE_CONFIG_DIR', join(root, '.claude'))
  const calls = await nativeReportMetrics(root, runs('claude'), root)
  expect(calls).toHaveLength(1)
  expect(calls[0]).toMatchObject({ runId: 'r0', usage: { totalTokens: 67, inputTokens: 55, outputTokens: 12 }, costs: [] })
})
it('charges only new Codex checkpoints and keeps distinct requests with identical last usage', async () => {
  const event = (sec: string, cumulative: number) => ({ type: 'event_msg', timestamp: day + sec + 'Z', payload: { type: 'token_count',
    info: { total_token_usage: { total_tokens: cumulative }, last_token_usage: { input_tokens: 10, output_tokens: 6, cached_input_tokens: 4 } } } })
  await save('codex/sessions/2026/12/10/rollout-time-' + sessionId + '.jsonl', [{ type: 'session_meta', payload: { id: sessionId } },
    { type: 'turn_context', payload: { model: 'gpt' } }, event('02', 100), event('07', 100), event('08', 116)])
  vi.stubEnv('CODEX_HOME', join(root, 'codex'))
  const calls = await nativeReportMetrics(root, runs('codex'))
  expect(calls.map(c => [c.runId, c.model, c.usage.totalTokens, c.cacheReadTokens])).toEqual([['r0', 'gpt', 16, 4], ['r1', 'gpt', 16, 4]])
})
