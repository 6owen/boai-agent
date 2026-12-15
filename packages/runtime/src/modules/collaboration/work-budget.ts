/*
 * [OUTPUT]: 工作账本记录真实调用与用量，归档旧额度，不限制执行次数和期限。
 * [INPUT]: 工作/自动化/本机交互预算、唯一请求身份、供应商用量和 SQLite 事务。
 * [OUTPUT]: 历史本机外部请求回执保留，新请求和晚到计量不再写入API预算；原身份校验保持。
 * [OUTPUT]: 自动化或真实协作请求的唯一共用账本、执行前幂等预留、逐调用幂等结算/未知用量与已清理请求拒绝；普通交流不创建预算。
 * [POS]: 协作工作账本的旧额度迁移、按调用预留与幂等结算。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import type { BudgetModelCall, ClearedBudgetModelCall, ModelUsage, WorkBudget } from '@boai/shared/domain'
import type { RecordTransaction } from '../../adapters/storage/product-store'

const row = <T extends { id: string }>(collection: string, value: T) => ({ collection, id: value.id, value })
export function upgradeWorkExecutionAllowance(budget: WorkBudget) {
  if (budget.deadlineAt === '' && [budget.maxModelCalls, budget.maxRuns, budget.maxOutputTokens,
    budget.maxWorkItems, budget.maxRetries, budget.maxReportRefreshes, budget.maxNoProgress].every(limit => limit === null)) return
  if (!budget.legacyLimits) budget.legacyLimits = { limits: {
    maxModelCalls: budget.maxModelCalls, maxRuns: budget.maxRuns, maxOutputTokens: budget.maxOutputTokens,
    maxWorkItems: budget.maxWorkItems, maxRetries: budget.maxRetries, maxReportRefreshes: budget.maxReportRefreshes,
    maxNoProgress: budget.maxNoProgress, deadlineAt: budget.deadlineAt,
  }, retainedAt: new Date().toISOString(), reason: 'retired-limit' }
  budget.maxModelCalls = null; budget.maxOutputTokens = null; budget.maxRuns = null
  budget.maxWorkItems = null; budget.maxRetries = null; budget.maxReportRefreshes = null; budget.maxNoProgress = null
  budget.deadlineAt = ''; budget.executionAllowanceVersion = 2; budget.limitAuthority = { kind: 'default' }
}
export async function reserveBudgetCall(tx: RecordTransaction, budget: WorkBudget, input: Omit<BudgetModelCall, 'budgetId' | 'usage' | 'usageComplete' | 'reservedAt'>) {
  const authorized = budget.origin
    ? budget.origin.occurrenceId === input.origin?.occurrenceId && budget.conversationId === input.conversationId && !input.collaborationRequestId
    : budget.collaborationRequestId
      ? budget.collaborationRequestId === input.collaborationRequestId && !input.origin
      : (budget.callUnit === 'external-turn' || budget.callUnit === 'mixed') && !!budget.sourceMessageId && budget.sourceMessageId === input.sourceMessageId && budget.conversationId === input.conversationId && !!input.workId && !!input.agentId && !input.origin && !input.collaborationRequestId
  if (budget.accounting !== 'model-calls-v1' || !authorized) throw new Error('模型请求没有匹配的原始预算')
  const previous = await tx.get<BudgetModelCall | ClearedBudgetModelCall>('budgetModelCalls', input.id)
  if (previous) {
    if ('status' in previous) throw new Error('模型调用记录已经清理，不能再次预留或执行')
    if (previous.budgetId !== budget.id || previous.runId !== input.runId || previous.turnId !== input.turnId || previous.phase !== input.phase || previous.conversationId !== input.conversationId || previous.collaborationRequestId !== input.collaborationRequestId || previous.sourceMessageId !== input.sourceMessageId || previous.workId !== input.workId || previous.agentId !== input.agentId || previous.callUnit !== (input.callUnit ?? (budget.callUnit === 'external-turn' ? 'external-turn' : undefined))) throw new Error('模型调用标识已用于另一请求')
    return previous
  }
  if (input.callUnit === 'external-turn') return // Native protocol identity is stored on the run/session, not the API ledger.
  const call: BudgetModelCall = { ...input, ...(input.callUnit || budget.callUnit === 'external-turn' ? { callUnit: input.callUnit ?? 'external-turn' as const } : {}), budgetId: budget.id, usage: {}, usageComplete: false, reservedAt: new Date().toISOString() }
  budget.modelCalls++; budget.unknownCalls = (budget.unknownCalls ?? 0) + 1; budget.usageIncomplete = true
  await tx.put(row('workBudgets', budget)); await tx.put(row('budgetModelCalls', call)); return call
}
/** A repeated receipt updates only positive deltas. Missing fields stay unknown, including after stop/restart. */
export async function settleBudgetCall(tx: RecordTransaction, id: string, runId: string, usage: ModelUsage, externalComplete = true) {
  const call = await tx.get<BudgetModelCall | ClearedBudgetModelCall>('budgetModelCalls', id)
  if (!call) return // History cleanup removed this receipt; never recreate its private references.
  if ('status' in call || call.callUnit === 'external-turn') return // Shared counters are retained, but cleared private sources never reappear.
  if (call.runId !== runId) throw new Error('模型用量不属于该运行')
  const budget = await tx.get<WorkBudget>('workBudgets', call.budgetId)
  if (!budget) throw new Error('模型调用预算缺失')
  for (const key of ['inputTokens', 'outputTokens', 'totalTokens'] as const) if (usage[key] !== undefined) {
    if (!Number.isFinite(usage[key]) || usage[key]! < 0) throw new Error('模型用量必须是已知的非负数')
    const value = Math.max(call.usage[key] ?? 0, usage[key]!)
    budget.usage[key] = (budget.usage[key] ?? 0) + value - (call.usage[key] ?? 0); call.usage[key] = value
  }
  const complete = (call.callUnit !== 'external-turn' || externalComplete) && ['inputTokens', 'outputTokens', 'totalTokens'].every(key => (call.callUnit === 'external-turn' ? usage : call.usage)[key as keyof ModelUsage] !== undefined)
  if (call.usageComplete !== complete) budget.unknownCalls = Math.max(0, (budget.unknownCalls ?? 0) + (complete ? -1 : 1))
  call.usageComplete = complete; call.settledAt ??= new Date().toISOString(); budget.usageIncomplete = (budget.unknownCalls ?? 0) > 0
  await tx.put(row('budgetModelCalls', call)); await tx.put(row('workBudgets', budget))
}
