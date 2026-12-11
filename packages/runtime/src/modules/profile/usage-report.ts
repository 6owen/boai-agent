/*
 * [INPUT]: 会话消息身份、原运行的配置和累计回执、Mastra 生成指标。
 * [OUTPUT]: 按运行开始日汇总的会话用量。缺失与真实零值分开，金额单位 USD。
 * [POS]: 只读用量报告。
 */
import type { ModelUsage } from '@boai/shared/domain'
import { localCalendarDate, shiftCalendarDate } from '@boai/shared/domain/calendar'
import type { ModelMetricCall, UsageAmounts, UsageDay, UsageProvider, UsageReport } from '@boai/shared/domain/profile'
import { knownTotal } from './profile-activity'

export interface ReportRun {
  native?: { kind: 'pi' | 'claude' | 'codex'; sessionId: string; finishedAt: string | null; codexHome: string | null; existingLogin: boolean }
  id: string; agentId: string; agentName: string; model: string | null; date: string; conversationId: string; provider: string | null; usage: ModelUsage | null
}
export interface ReportRecords {
  runs: ReportRun[]
  messages: { conversationId: string; sender: 'agent' | 'user'; count: number }[]
  receipts: { runId: string; usage: ModelUsage | null }[]
}

const amounts = (): UsageAmounts => ({ tokens: null, cost: null })
const valid = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0
const add = (sum: number | null, value: number | null | undefined) => valid(value) ? (sum ?? 0) + value : sum

export function buildUsageReport(from: string, to: string, records: ReportRecords, metrics: ModelMetricCall[]): UsageReport {
  const days = new Map<string, { day: UsageDay; byProvider: Map<string, UsageDay['providers'][number]> }>()
  for (let date = from; date <= to; date = shiftCalendarDate(date, 1)) {
    days.set(date, { day: { date, ...amounts(), providers: [] }, byProvider: new Map() })
  }
  const providers = new Map<string, UsageProvider>()
  const models = new Map<string, UsageReport['models'][number]>()
  const employees = new Map<string, UsageReport['employees'][number]>()
  const sessions = new Set<string>()
  const totals: UsageReport['totals'] = { ...amounts(), sessions: 0, userMessages: 0, assistantMessages: 0,
    input: null, output: null, cached: null, cacheWrite: null, uncachedInput: null, processedTokens: null, cacheHitRate: null }
  for (const row of records.messages) {
    sessions.add(row.conversationId)
    if (row.sender === 'user') totals.userMessages += row.count
    else totals.assistantMessages += row.count
  }
  function byRun<T extends { runId: string }>(rows: T[]) {
    const grouped = new Map<string, T[]>()
    for (const row of rows) {
      const previous = grouped.get(row.runId)
      if (previous) previous.push(row)
      else grouped.set(row.runId, [row])
    }
    return grouped
  }
  const official = byRun(metrics), legacy = byRun(records.receipts)
  let cacheDenominator = 0, cacheNumerator = 0
  for (const run of records.runs) {
    const bucket = days.get(localCalendarDate(run.date))
    if (!bucket) continue
    sessions.add(run.conversationId)
    // A run's official spans supersede its cumulative total and legacy per-call receipts.
    const readings: { usage: ModelUsage | null; metric?: ModelMetricCall }[] =
      official.get(run.id)?.map(metric => ({ usage: metric.usage, metric }))
      ?? (run.usage && Object.values(run.usage).some(valid) ? [{ usage: run.usage }] : legacy.get(run.id) ?? [{ usage: null }])
    for (const { usage, metric } of readings) {
      // An attempt that failed before selecting a provider made no attributable model call.
      if (!run.provider && !metric && !usage && !run.model) continue
      const key = (metric?.phase === 'native' && metric.provider) || run.provider || metric?.provider || '未知服务商'
      const provider = providers.get(key) ?? { provider: key, ...amounts(), missingTokens: 0, missingCost: 0 }
      providers.set(key, provider)
      let segment = bucket.byProvider.get(key)
      if (!segment) {
        segment = { provider: key, ...amounts() }
        bucket.byProvider.set(key, segment)
        bucket.day.providers.push(segment)
      }
      const model = metric?.model || run.model || '未知模型'
      const modelKey = JSON.stringify([key, model])
      const modelRow = models.get(modelKey) ?? { model, provider: key, ...amounts() }
      const employee = employees.get(run.agentId) ?? { id: run.agentId, name: run.agentName, ...amounts() }
      models.set(modelKey, modelRow)
      employees.set(run.agentId, employee)
      const processed = knownTotal(usage ?? undefined)
      const input = usage?.inputTokens, cached = metric?.cacheReadTokens, write = metric?.cacheWriteTokens
      const tokens = processed === null ? null : Math.max(0, processed - (valid(cached) ? cached : 0))
      const usd = metric?.costs.find(cost => cost.currency.toUpperCase() === 'USD')?.amount
      for (const summary of [provider, segment, modelRow, employee, bucket.day, totals]) {
        summary.tokens = add(summary.tokens, tokens)
        summary.cost = add(summary.cost, usd)
      }
      if (tokens === null) provider.missingTokens++
      if (!valid(usd) || !metric?.costComplete) provider.missingCost++
      totals.processedTokens = add(totals.processedTokens, processed)
      totals.input = add(totals.input, input)
      totals.output = add(totals.output, usage?.outputTokens)
      totals.cached = add(totals.cached, cached)
      totals.cacheWrite = add(totals.cacheWrite, write)
      if (valid(input) && valid(cached) && cached <= input) {
        cacheNumerator += cached
        cacheDenominator += input
        totals.uncachedInput = add(totals.uncachedInput, input - cached - (valid(write) ? write : 0))
      }
    }
  }
  totals.sessions = sessions.size
  totals.cacheHitRate = cacheDenominator ? cacheNumerator / cacheDenominator : null
  return { totals, employees: [...employees.values()], models: [...models.values()], days: [...days.values()].map(item => item.day), providers: [...providers.values()] }
}
