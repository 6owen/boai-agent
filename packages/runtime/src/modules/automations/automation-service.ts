/*
 * [OUTPUT]: 时钟同步只读计划。启动和过期原生回调核对最近一期，补跑复用同一时刻认领和原消息事务。
 * [OUTPUT]: 已有计划启动时完成时钟核对。仅人格行为的时钟经同一队列后台启动，成功时不重复刷新聊天。
 * [OUTPUT]: 会话队列和调度准入使用同一持久顺序；执行器容量单独判断。
 * [OUTPUT]: 执行状态沿 shared/domain/automations 的完整状态或在途判断读取。
 * [OUTPUT]: 员工定时只将消息提交给普通会话；会话状态由聊天运行时负责。
 * [OUTPUT]: 2026-11-27 会话删除后的定时日志墓碑不进入可见历史或活动状态。
 * [OUTPUT]: 2026-11-25 定时历史不再回填或更新旧看板；旧人工记录兼容尊重删除墓碑。
 * [OUTPUT]: 已提交任务结果发一次瞬时通知；恢复只校正状态，不重放通知或执行。
 * [OUTPUT]: 任务消息队列支持按版本移除和优先执行；固定当前会话的中断目标，保留其他队列并等待实际退出。
 * [OUTPUT]: 单次预约经原生后继游标适配正常派发，原受理事务消费并暂停注册；业务预览仍只有目标时刻，原指纹及历史保持。
 * [OUTPUT]: 启动按真实员工执行关联补齐旧定时assignment，保留任务ID/会话/人工状态；孤立来源字段和内部progress不晋升。
 * [OUTPUT]: 员工指派私有元数据保留本次要求快照；恢复不推断任务交付，原定时规则保持。
 * [OUTPUT]: 采用旧手动任务/执行记录的任务身份，不重新运行；手动续做按任务版本固定本次执行。
 * [OUTPUT]: 新员工任务默认绑定主聊天，原计划保留明确策略；定时计划默认列表不混入普通任务。
 * [OUTPUT]: 员工任务FIFO队列沿原事务认领/投递；取消未开始任务不调用Agent，恢复不重放已开始工作。
 * [OUTPUT]: 取消自动化固定执行时限；旧时间预算取消仅由本人显式继续恢复，原occurrence、预算计账、容量与人工停止门禁保持。
 * [OUTPUT]: 员工人格行为复用原Mastra时钟与同一日程同步队列，原用户自动化定义和Work保持。
 * [OUTPUT]: 删除历史后移除内存/时限，旧手动请求明确拒绝、原周期触发只核对不重放。
 * [OUTPUT]: 恢复计划保留月日期/开始日期与描述，避免启停改写新日程。
 * [OUTPUT]: 六种创建频率共用保存协议；手动计划不注册周期时钟，旧时钟切手动时暂停。
 * [OUTPUT]: 恢复先核对原修改回执的计划ID和所见版本，旧身份不能用于其他恢复。
 * [OUTPUT]: 明确员工/群归属及分工校验；新归属默认隔离任务上下文，旧计划保留原策略。
 * [OUTPUT]: 2026-10-13本机不展示/计入BOAI用量与预算；API独立受限，原生停止/身份/成果与未知不重放保持，实际验证归13组06 §147。
 * [OUTPUT]: 原生时钟与唯一账本保持；异步运行配置核对覆盖保存、受理、执行、监控与明确补充。
 * [INPUT]: 产品事务账本、原生日程适配器与宿主许可/消息投递。
 * [OUTPUT]: 固定原问题消息的接续提交保留其他未答轮次，并与原Work补充共用事务。
 * [OUTPUT]: 通讯录删除在宿主临界区暂停关联计划，定向终结关联等待并异步同步原生日程；稳定创建回执查询/重试与显式恢复；异步监控读取、提交前授权复核、停止待退出与无模型比较；全历史待处理计数与最近结束结果投影；预算追加后的计时器重排与旧期限回调隔离，系统时钟回拨不延长已启动时限；持久通知消费唤醒与预算停止原因；新任务聊天准备/授权、共享规则的纯日程预览和完整分页查询；指定 occurrence 的补充上下文与事务提交入口；原始预算期限与计算槽释放后的接续重查；有界配置同步、事务投递、跨工作结果汇总、停止待退出与重启证据核对；不自动重放业务。
 * [POS]: 自动化用例入口，SQLite 为权威，内存仅供活跃状态查询。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import type { Conversation } from '@boai/shared/domain'
import type { ConversationQueueAction } from '@boai/shared/domain/message-queue'
import { prepareQueueAction, finishQueueAction } from '../conversations/message-queue'
import { join } from 'node:path'
import { z } from 'zod'
import { parseSchedule, ScheduleError } from '@boai/shared/domain/schedules'
import { isEmployeeTaskAssignment } from '@boai/shared/domain/tracked-tasks'
import type { AutomationCreationSource, AutomationDefinition, AutomationInput, AutomationListQuery, AutomationOccurrence, AutomationsView, AutomationOrigin, AutomationMonitorRead } from '@boai/shared/domain/automations'
import { automationNeedsAttention, isOngoingOccurrence, compareQueuedOccurrences } from '@boai/shared/domain/automations'
import type { Message } from '@boai/shared/domain'
import { ProductStore, type RecordTransaction, type StoredRecord } from '../../adapters/storage/product-store'
import type { NativeSchedules, NativeAutomationVersion } from './native-schedules'
import { monitorPolicySchema } from './automation-monitor'
import { linkEmployeeTask, syncEmployeeTask, taskIdentity, hasEmployeeTaskResult } from './employee-task-records'
import { AutomationRepository } from './automation-repository'
import { automationCollaborationSchema, automationOwnerSchema, isEmployeeSchedule, scheduleApproval } from './automation-plan'
import { AUTOMATION_WORKFLOW, AUTOMATION_MISFIRE_MS, nativeScheduleCron, recentScheduleTime, activeOccurrence, sharesTaskExecutor, MAX_ACTIVE_AUTOMATIONS, nextTimes, scheduleSchema, automationCron, normalizeSchedule } from './schedule-policy'
export { calendarSlot, automationCron, nextTimes } from './schedule-policy'

export const automationInputSchema = scheduleSchema.extend({ employeeTask: z.object({ id: z.string().min(1).max(200), expectedRevision: z.number().int().positive(), requirements: z.string().max(40000).optional(), message: z.custom<import('@boai/shared/ipc').Methods['sendMessage']['input']>().optional() }).strict().optional(), purpose: z.literal('employee-task').optional(), owner: automationOwnerSchema.optional(), collaboration: automationCollaborationSchema.optional(), requestId: z.string().min(1).max(200).optional(), id: z.string().max(200).optional(), expectedRevision: z.number().int().positive().optional(), name: z.string().trim().min(1).max(100), description: z.string().trim().max(1000).optional(), prompt: z.string().trim().min(1).max(40000), conversationPolicy: z.enum(['existing-conversation', 'new-conversation']).optional(), conversationId: z.string().min(1).max(200).optional(), employeeIds: z.array(z.string().min(1).max(200)).min(1).max(12).optional(), enabled: z.boolean(), notify: z.boolean(), notificationPolicy: z.enum(['all_results', 'important_only', 'muted']).optional(), taskKind: z.enum(['report', 'monitor']).optional(), monitor: monitorPolicySchema.optional() }).strict()
export const automationSchema = automationInputSchema.transform(value => {
  const conversationPolicy = value.conversationPolicy ?? (value.owner && value.taskKind !== 'monitor' ? 'new-conversation' : 'existing-conversation')
  const employeeIds = value.employeeIds ?? (conversationPolicy === 'new-conversation' ? value.owner?.kind === 'employee' ? [value.owner.employeeId] : value.collaboration?.assignments.map(item => item.employeeId) : undefined)
  return { ...value, conversationPolicy, employeeIds }
}).superRefine((value, ctx) => {
  if (value.taskKind === 'monitor') {
    if (!value.monitor || value.conversationPolicy === 'new-conversation' || value.monitor.source.conversationId !== value.conversationId) ctx.addIssue({ code: 'custom', path: ['monitor'], message: '监控需指定聊天及该聊天已发布的 JSON 文件' })
  } else if (value.monitor) ctx.addIssue({ code: 'custom', path: ['monitor'], message: '报告任务不能包含监控规则' })
  if (value.conversationPolicy === 'new-conversation') {
    if (!value.employeeIds?.length || value.conversationId || !value.collaboration && value.employeeIds.length !== 1) ctx.addIssue({ code: 'custom', path: ['employeeIds'], message: '独立任务需选择一名员工或明确群分工，不能同时指定聊天' })
  } else if (!value.conversationId || value.employeeIds?.length) ctx.addIssue({ code: 'custom', path: ['conversationId'], message: '请选择目标会话；员工沿用会话成员' })
  if (value.employeeIds && new Set(value.employeeIds).size !== value.employeeIds.length) ctx.addIssue({ code: 'custom', path: ['employeeIds'], message: '参与员工不能重复' })
  if (value.owner?.kind === 'employee' && value.conversationPolicy === 'new-conversation' && (value.employeeIds?.length !== 1 || value.employeeIds[0] !== value.owner.employeeId)) ctx.addIssue({ code: 'custom', path: ['owner'], message: '员工计划必须由归属员工执行' })
  if (value.collaboration) {
    const members = value.collaboration.assignments.map(item => item.employeeId)
    if (value.owner?.kind !== 'group' || value.conversationPolicy !== 'new-conversation' || value.taskKind === 'monitor' || members.length !== value.employeeIds?.length || members.some(id => !value.employeeIds?.includes(id))) ctx.addIssue({ code: 'custom', path: ['collaboration'], message: '群分工须归属BOAI群、使用独立任务上下文且参与名单一致' })
  } else if (value.owner?.kind === 'group' && value.conversationPolicy === 'new-conversation') ctx.addIssue({ code: 'custom', path: ['collaboration'], message: '请选择群内参与员工及汇总负责人，保存明确分工' })
})
interface Hooks {
  dispatchSession?(definition: AutomationDefinition, occurrence: AutomationOccurrence, conversation: Conversation, commit: (message: Message, records: StoredRecord[]) => Promise<void>): Promise<Message>
  behaviors?: Pick<import('./agent-behaviors').AgentBehaviorService, 'dispatch' | 'synchronize' | 'hasSchedules'>
  critical<T>(operation: () => Promise<T>): Promise<T>
  validate(target: string | AutomationInput, legacy?: boolean): string | Promise<string>
  busy(conversationId: string, employeeIds?: string[]): boolean
  prepareInput?(input: AutomationInput): Promise<AutomationInput>
  executionDefinition?(definition: AutomationDefinition): Promise<AutomationDefinition>
  prepareConversation?(definition: AutomationDefinition, occurrence: AutomationOccurrence): Promise<StoredRecord[]>
  dispatch(d: AutomationDefinition, o: AutomationOccurrence, origin: AutomationOrigin, commit: (message: Message, records: StoredRecord[]) => Promise<void>): Promise<Message>
  readMonitor?(definition: AutomationDefinition, signal: AbortSignal): Promise<AutomationMonitorRead>
  inspect(o: AutomationOccurrence): Partial<AutomationOccurrence> | undefined | Promise<Partial<AutomationOccurrence> | undefined>
  cancel(o: AutomationOccurrence, options?: { endWaiting: boolean }): Promise<void>
  changed(): void
  notify(): void
  taskResult?(occurrence: AutomationOccurrence): Promise<void>
  capacityAvailable?(): void
}
const retryDelays = [1000, 3000, 10000]

export class AutomationService {
  private definitions = new Map<string, AutomationDefinition>()
  private occurrences = new Map<string, AutomationOccurrence>()
  private repository: AutomationRepository
  private native?: NativeSchedules
  private tail: Promise<unknown> = Promise.resolve()
  private monitors = new Map<string, { controller: AbortController; task: Promise<void> }>()
  private syncTimer?: ReturnType<typeof setTimeout>
  private retryCount = 0
  private initialized = false
  private closing = false
  private backingUp = false
  private error?: string
  private observing = false
  private observeAgain = false
  constructor(private store: ProductStore, private dataPath: string, private hooks: Hooks) { this.repository = new AutomationRepository(store, dataPath) }
  hasActiveConversation(id: string) { return [...this.occurrences.values()].some(item => item.conversationId === id && activeOccurrence.has(item.status)) }
  forgetHistory(id: string) { this.occurrences.delete(id) }
  replaceHistory(occurrences: AutomationOccurrence[]) {
    for (const item of occurrences) {
      if (item.deletedAt) this.forgetHistory(item.id)
      else this.occurrences.set(item.id, item)
    }
  }
  private serialize<T>(fn: () => Promise<T>) { const next = this.tail.then(fn); this.tail = next.catch(() => {}); return next }
  private async refreshDefinitions() {
    const plans = await this.store.load<AutomationDefinition>('automations')
    this.definitions = new Map(plans.map(d => [d.id, d]))
  }
  private async refresh() {
    const view = await this.repository.view()
    this.definitions = new Map(view.definitions.map(d => [d.id, d])); this.occurrences = new Map(view.occurrences.map(o => [o.id, o]))
    return view
  }
  async init() {
    await this.repository.migrate(); await this.repository.migrateOwners();
    await this.store.transaction(async tx => {
      for (let task of await tx.list<import('@boai/shared/domain/tracked-tasks').TrackedTask>('agentTasks')) {
        if (task.sourceKind === 'schedule') continue
        if (isEmployeeTaskAssignment(task) && (task.sourceKind === 'manual' || task.sourceKind === 'message')) {
          task = { ...task, kind: 'assignment', revision: task.revision + 1 }
          delete task.sourceKind
          await tx.put({ collection: 'agentTasks', id: task.id, value: task })
        }
        const latest = task.latestOccurrenceId ? await tx.get<AutomationOccurrence>('automationOccurrences', task.latestOccurrenceId) : undefined
        if (isEmployeeTaskAssignment(task)) {
          if (['blocked', 'waiting_input'].includes(task.status)) await tx.put({ collection: 'agentTasks', id: task.id, value: { ...task, status: 'pending', revision: task.revision + 1 } })
          else if (task.status === 'in_progress' && latest) await syncEmployeeTask(tx, latest, true)
          continue
        }
        if (['blocked', 'waiting_input'].includes(task.status) || task.status === 'in_progress' && task.statusSource !== 'manual' && latest && !isOngoingOccurrence(latest.status)) await tx.put({ collection: 'agentTasks', id: task.id, value: { ...task, status: 'in_review', revision: task.revision + 1 } })
      }
      for (const d of await tx.list<AutomationDefinition>('automations')) {
        if (!d.deletedAt && isEmployeeSchedule(d) && /^[a-f0-9]{64}$/.test(d.authorizedFingerprint)) {
          // An old hash has no permission details. Only translate exact matches, never grant a changed scope.
          const agent = await tx.get<import('@boai/shared/domain').DigitalAgent>('agents', d.employeeIds![0])
          if (agent && (agent.directoryRevision ?? 0) <= 1) {
            let upgraded: string | undefined
            try {
              if (await this.hooks.validate(d, true) === d.authorizedFingerprint) upgraded = await this.hooks.validate(d)
            } catch { /* A removed or unavailable employee stays blocked until reviewed. */ }
            if (upgraded && upgraded !== d.authorizedFingerprint) await tx.put({ collection: 'automations', id: d.id, value: { ...d, authorizedFingerprint: upgraded } })
          }
        }
        if (d.purpose !== 'employee-task' || d.employeeTask || d.deletedAt || d.owner?.kind !== 'employee') continue
        const id = taskIdentity(`definition:${d.id}`)
        if (!await tx.get('deletedEmployeeTasks', id) && !await tx.get('employeeTaskMigrations', id) && !await tx.get('agentTasks', id)) await tx.put({ collection: 'agentTasks', id, value: { id, agentId: d.owner.employeeId, kind: 'assignment', title: d.name, description: d.prompt, status: 'pending', steps: [], note: '', revision: 1, createdAt: d.createdAt, updatedAt: d.updatedAt } })
        await tx.put({ collection: 'employeeTaskMigrations', id, value: { id } })
      }
      for (const o of await tx.list<AutomationOccurrence>('automationOccurrences')) {
        if (o.purpose !== 'employee-task' || o.taskId) continue
        const d = await tx.get<AutomationDefinition>('automations', o.automationId)
        if (d) await linkEmployeeTask(tx, d, o, true)
      }
    }); await this.repository.recover(); await this.refresh()
    await this.hooks.critical(() => this.reconcile(true))
    if (this.definitions.size) await this.synchronize()
    // When there are no product schedules, give the first snapshot a turn before
    // loading the personality clock. Explicit changes and backup start it immediately.
    else if (await this.hooks.behaviors?.hasSchedules()) this.scheduleSync(300)
    this.initialized = true
    await this.serialize(() => this.recoverDue(true))
  }
  async assertExecutable(origin: AutomationOrigin, conversationId: string) {
    if (await this.hooks.validate(conversationId) !== origin.authorizedFingerprint) throw new Error('自动化授权的员工或会话配置已变更')
    return this.repository.assertExecutable(origin, conversationId)
  }
  async replyContext(id: string) {
    const o = (await this.repository.view()).occurrences.find(o => o.id === id)
    if (!o?.messageId) throw new Error('本次运行的原始消息已不可用')
    return o
  }
  /** Host critical section also covers the human reply and the newly acquired compute slot. */
  async reply(origin: AutomationOrigin, conversationId: string, expectedVersion: number, questionMessageId: string, records: StoredRecord[], commitQuestion?: (tx: RecordTransaction) => Promise<void>) {
    if (await this.hooks.validate(conversationId) !== origin.authorizedFingerprint) throw new Error('自动化授权的员工或会话配置已变更')
    const o = await this.repository.reply(origin, conversationId, expectedVersion, questionMessageId, records, commitQuestion)
    this.occurrences.set(o.id, o)
  }
  /** Called under the host critical section, with retry records committed in the same transaction. */
  async resume(origin: AutomationOrigin, conversationId: string, records: StoredRecord[], continuedByUser = false) {
    if (await this.hooks.validate(conversationId) !== origin.authorizedFingerprint) throw new Error('自动化授权的员工或会话配置已变更')
    const o = await this.repository.resume(origin, conversationId, records, continuedByUser)
    this.occurrences.set(o.id, o)
  }
  async synchronizeBehaviors() { return this.serialize(async () => { if (this.closing || this.backingUp) throw new Error('时钟正在退出或备份'); await this.ensureNative(); await this.hooks.behaviors?.synchronize(this.native!) }) }
  private async ensureNative() {
    if (this.native) return
    clearTimeout(this.syncTimer)
    this.syncTimer = undefined
    const { NativeSchedules } = await import('./native-schedules')
    const native = new NativeSchedules(join(this.dataPath, 'automation-mastra.sqlite'), (id, revision, runId, time, version) => this.admit(id, revision, 'schedule', runId, time, version).then(() => {}), (input, runId, time) => this.hooks.behaviors?.dispatch(input, runId, time) ?? Promise.reject(new Error('行为服务未注册')))
    try {
      await native.init(); this.native = native
      const schedules = await native.mastra.schedules.list({ workflowId: AUTOMATION_WORKFLOW })
      await this.refreshDefinitions()
      // Pause unknown ownership before starting any worker. Product tombstones remain authoritative.
      for (const schedule of schedules) {
        const d = [...this.definitions.values()].find(d => `schedule_boai-${d.id}` === schedule.id)
        if (!d || d.deletedAt) { await native.mastra.schedules.pause(schedule.id); continue }
        for await (const trigger of native.history(schedule.id)) {
          const runId = trigger.runId ?? `trigger:${schedule.id}:${trigger.id ?? trigger.scheduledFireAt}`
          await this.repository.recordUnaccountedTrigger(d.id, runId, trigger.scheduledFireAt, trigger.id)
        }
        if (schedule.lastRunId) {
          const prefix = `sched_${schedule.id}_`, suffix = schedule.lastRunId.startsWith(prefix) ? schedule.lastRunId.slice(prefix.length) : ''
          if (/^\d{13}$/.test(suffix)) await this.repository.recordUnaccountedTrigger(d.id, schedule.lastRunId, Number(suffix))
        }
      }
      for (const d of this.definitions.values()) await this.sync(d)
      await this.hooks.behaviors?.synchronize(native)
      await this.refresh(); await native.start()
    } catch (error) { this.native = undefined; await native.close().catch(() => {}); throw error }
  }
  private async sync(initial: AutomationDefinition) {
    if (!this.native) return
    let d = initial
    // A concurrent editor may advance the product revision during native I/O. Never acknowledge that stale projection.
    for (let attempt = 0; attempt < 3; attempt++) {
      let error: string | undefined
      try {
        const id = `schedule_boai-${d.id}`, existing = await this.native.mastra.schedules.get(id)
        const dormant = d.frequency === 'manual' || d.frequency === 'once' && (d.onceConsumedAt || Date.parse(d.onceAt ?? '') <= Date.now())
        const cron = dormant ? d.cron : nativeScheduleCron(d)
        const status = d.enabled && !d.deletedAt && !d.onceConsumedAt ? 'active' : 'paused'
        const inputData = { automationId: d.id, revision: d.revision, executionRevision: d.executionRevision, scheduleGeneration: d.scheduleGeneration }
        if (dormant) { if (existing && existing.status !== 'paused') await this.native.mastra.schedules.pause(existing.id) }
        else if (!existing) await this.native.mastra.schedules.create({ id, workflowId: AUTOMATION_WORKFLOW, cron, timezone: d.timezone, inputData, status })
        else if (existing.status !== status || existing.cron !== cron || existing.timezone !== d.timezone || JSON.stringify('inputData' in existing ? existing.inputData : null) !== JSON.stringify(inputData)) {
          // Supplying even an unchanged cron makes Mastra recompute nextFireAt and discard a retained due slot.
          await this.native.mastra.schedules.update(existing.id, { ...(existing.cron !== cron ? { cron } : {}), ...(existing.timezone !== d.timezone ? { timezone: d.timezone } : {}), inputData, status })
        }
      } catch (cause) { error = String(cause) }
      const applied = await this.repository.acknowledgeSync(d.id, d.revision, error)
      if (applied) { this.definitions.set(applied.id, applied); return }
      const current = await this.store.get<AutomationDefinition>('automations', d.id)
      if (!current) { this.definitions.delete(d.id); return }
      d = current
    }
    throw new Error('自动化配置持续变化，日程同步尚未完成')
  }
  private async synchronize(id?: string) {
    try {
      await this.ensureNative(); await this.refreshDefinitions()
      for (const d of this.definitions.values()) if (d.id === id || d.sync !== 'synced' || d.appliedRevision !== d.revision) await this.sync(d)
      this.error = undefined
    } catch (error) {
      this.error = String(error)
      await this.refreshDefinitions()
      for (const d of this.definitions.values()) if (d.id === id || d.sync !== 'synced') await this.repository.acknowledgeSync(d.id, d.revision, this.error)
      await this.refreshDefinitions()
    }
    if (this.error || [...this.definitions.values()].some(d => d.sync !== 'synced')) this.scheduleSync()
    this.hooks.notify()
  }
  private scheduleSync(initialDelay?: number) {
    if (this.closing || this.backingUp || this.syncTimer || this.retryCount >= retryDelays.length) return
    this.syncTimer = setTimeout(() => {
      this.syncTimer = undefined
      void this.serialize(async () => {
        if (this.closing || this.backingUp) return
        await this.synchronize()
        if (initialDelay === undefined || this.error || this.definitions.size) this.hooks.changed()
      }).catch(error => { this.error = String(error); this.hooks.changed() })
    }, initialDelay ?? retryDelays[this.retryCount++])
    this.syncTimer.unref()
  }
  save(input: AutomationInput, authorize?: () => Promise<void>, creationSource?: AutomationCreationSource, creationFingerprint?: string, approval?: string) {
    if (input.employeeTask && input.purpose !== 'employee-task') throw new ScheduleError('INVALID_INPUT', '任务执行必须归属员工任务', ['purpose'])
    if (input.purpose === 'employee-task' && (input.frequency !== 'manual' || input.owner?.kind !== 'employee')) throw new ScheduleError('INVALID_INPUT', '员工任务必须归属单个员工并手动执行', ['purpose', 'frequency'])
    return this.serialize(async () => {
      if (this.closing || this.backingUp) throw new Error('调度服务正在关闭或备份')
      const submitted = parseSchedule(automationInputSchema, input), fingerprint = creationFingerprint ?? JSON.stringify(submitted)
      const d = await this.hooks.critical(async () => {
        await authorize?.()
        const prior = !submitted.id ? await this.repository.creation(submitted.requestId, fingerprint) : null
        if (prior) return prior
        const value = parseSchedule(automationSchema, normalizeSchedule(await this.hooks.prepareInput?.(submitted) ?? submitted))
        const previous = value.id ? await this.store.get<AutomationDefinition>('automations', value.id) : undefined
        if (value.frequency === 'once' && (!previous || previous.onceAt !== value.onceAt || !previous.enabled && value.enabled) && Date.parse(value.onceAt!) <= Date.now()) throw new ScheduleError('PAST_TRIGGER_TIME', '单次定时时间已过，请选择新的未来时间。', ['trigger'])
        let scope = await this.hooks.validate(value)
        if (approval && (!previous || !isEmployeeSchedule(previous) || approval !== scheduleApproval(previous, scope))) throw new Error('执行设置已变化，请重新确认')
        if (!approval && previous && isEmployeeSchedule(previous) && isEmployeeSchedule(value) && previous.employeeIds![0] === value.employeeIds![0] && scope !== previous.authorizedFingerprint) {
          if (!previous.enabled && value.enabled) throw new Error('执行设置已变化，请在定时任务页确认后启用')
          // Renaming or rescheduling does not authorize a different execution environment.
          scope = previous.authorizedFingerprint
        }
        return this.repository.save(value, scope, creationSource, fingerprint)
      })
      this.retryCount = 0; await this.synchronize(d.id); this.hooks.changed()
      const current = this.definitions.get(d.id)
      return structuredClone(current?.revision === d.revision ? current : d)
    })
  }
  creation(requestId: string, fingerprint?: string, includeDeleted = false) { return this.repository.creation(requestId, fingerprint, includeDeleted) }
  mutationResult(requestId: string) { return this.repository.mutationResult(requestId) }
  async resumePlan(id: string, request?: { requestId?: string; expectedRevision?: number; approval?: string }, authorize?: () => Promise<void>) {
    const { requestId, expectedRevision, approval } = request ?? {}
    if (requestId && expectedRevision !== undefined) {
      const prior = await this.hooks.critical(async () => { await authorize?.(); return this.repository.mutation(requestId, { id, expectedRevision }) })
      if (prior) return prior
    }
    const d = await this.store.get<AutomationDefinition>('automations', id)
    if (!d || d.deletedAt) throw new ScheduleError('NOT_FOUND', '定时任务不存在')
    return this.save({ id, purpose: d.purpose, expectedRevision: expectedRevision ?? d.revision, requestId, owner: d.owner, collaboration: d.collaboration, name: d.name, description: d.description, prompt: d.prompt, conversationPolicy: d.conversationPolicy, conversationId: d.conversationId, employeeIds: d.employeeIds, frequency: d.frequency, startsOn: d.startsOn, dayOfMonth: d.dayOfMonth, time: d.time, weekday: d.weekday, daysOfWeek: d.daysOfWeek, timezone: d.timezone, enabled: true, notify: d.notify, notificationPolicy: d.notificationPolicy, taskKind: d.taskKind, monitor: d.monitor }, authorize, undefined, undefined, approval)
  }
  pause(id: string, deleted = false, request?: { requestId: string; expectedRevision: number }, authorize?: () => Promise<void>) {
    return this.serialize(async () => {
      const definition = await this.hooks.critical(async () => { await authorize?.(); return this.repository.pause(id, deleted, request) })
      this.retryCount = 0; await this.synchronize(id); this.hooks.changed()
      return definition
    })
  }
  /** Called inside the host's mutation gate; native synchronization is queued without re-entering it. */
  async detachContacts(agentIds: string[], conversationIds: string[]) {
    const view = await this.repository.view()
    const affected = view.definitions.filter(d => !d.deletedAt && (d.employeeIds?.some(id => agentIds.includes(id)) || conversationIds.includes(d.conversationId ?? '') || d.owner?.kind === 'employee' && agentIds.includes(d.owner.employeeId) || d.owner?.kind === 'group' && conversationIds.includes(d.owner.conversationId)))
    const definitionIds = new Set(affected.map(d => d.id))
    const waiting = view.occurrences.filter(o => isOngoingOccurrence(o.status) && (definitionIds.has(o.automationId) || conversationIds.includes(o.conversationId)))
    if (waiting.some(o => activeOccurrence.has(o.status) || this.monitors.has(o.id))) throw new Error('关联自动化仍在执行或收尾，请先停止并等待结束后再删除')
    for (const definition of affected.filter(d => d.enabled)) await this.repository.pause(definition.id)
    for (const occurrence of waiting) {
      const saved = await this.repository.updateOccurrence(occurrence.id, occurrence.stateVersion, { status: 'cancelling', cancellationCause: 'user', cancellationRequestedAt: new Date().toISOString(), reason: '关联员工或群聊已删除，等待已终结' })
      if (!saved) throw new Error('关联自动化状态已变化，请重试删除')
      this.occurrences.set(saved.id, saved)
      await this.hooks.cancel(saved, { endWaiting: true })
      const ended = await this.repository.updateOccurrence(saved.id, saved.stateVersion, { status: 'cancelled', deliveryStatus: 'unknown', finishedAt: new Date().toISOString(), waitingTurnIds: [] })
      if (ended) this.occurrences.set(ended.id, ended)
    }
    if (!affected.length && !waiting.length) return
    await this.refresh()
    void this.serialize(async () => { await this.synchronize(); this.hooks.changed() }).catch(error => { this.error = String(error); this.hooks.changed() })
  }
  /** The sidebar only needs the synchronized plans. History is paged separately. */
  async listDefinitions() {
    await this.tail
    const definitions = [...this.definitions.values()].filter(d => !d.deletedAt && d.purpose !== 'employee-task')
    return { definitions: structuredClone(definitions), error: this.error }
  }
  async view(): Promise<AutomationsView> {
    await this.tail; const { definitions, occurrences } = await this.refresh()
    const sorted = occurrences.sort((a, b) => b.startedAt.localeCompare(a.startedAt) || b.id.localeCompare(a.id))
    const latest = new Map<string, AutomationOccurrence>(), counts = new Map<string, number>()
    let attentionCount = 0
    for (const o of sorted) {
      const prior = latest.get(o.automationId)
      if (!prior || (o.finishedAt ?? o.startedAt) > (prior.finishedAt ?? prior.startedAt) || (o.finishedAt ?? o.startedAt) === (prior.finishedAt ?? prior.startedAt) && o.id > prior.id) latest.set(o.automationId, o)
      if (o.purpose !== 'employee-task' && automationNeedsAttention(o)) { attentionCount++; counts.set(o.automationId, (counts.get(o.automationId) ?? 0) + 1) }
    }
    return structuredClone({ definitions: definitions.filter(d => !d.deletedAt && d.purpose !== 'employee-task').map(d => ({ ...d, nextTimes: d.enabled && d.sync === 'synced' ? nextTimes(d) : [], latestOccurrence: latest.get(d.id), attentionCount: counts.get(d.id) ?? 0 })), occurrences: sorted.filter(o => o.purpose !== 'employee-task').slice(0, 300), attentionCount, available: !this.closing && !this.error, error: this.error })
  }
  run(id: string, requestId: string, authorize?: () => Promise<void>, review?: { expectedRevision?: number; approval?: string }) {
    return this.serialize(() => this.admitNow(id, review?.expectedRevision, 'manual', requestId, Date.now(), undefined, authorize, review?.approval))
  }
  async list(query: AutomationListQuery) {
    const page = await this.store.queryAutomationDefinitions(query)
    return { ...page, definitions: page.definitions.map(d => ({ ...d, nextTimes: d.enabled && d.sync === 'synced' ? nextTimes(d) : [] })) }
  }
  async occurrence(id: string) { const page = await this.store.automationHistory({ id, limit: 1 }); if (!page.occurrences[0]) throw new Error('本次执行记录不存在'); return page.occurrences[0] }
  history(input: unknown) {
    const query = z.object({ taskId: z.string().min(1).max(200).optional(), employeeId: z.string().min(1).max(200).optional(), automationId: z.string().min(1).max(200).optional(), attentionOnly: z.boolean().optional(), search: z.string().trim().max(200).optional(), status: z.enum(['all', 'active', 'completed', 'attention']).optional(), before: z.object({ startedAt: z.iso.datetime(), id: z.string().min(1).max(500) }).strict().optional(), limit: z.number().int().min(1).max(100).default(30) }).strict().parse(input)
    return this.store.automationHistory(query)
  }
  preview(input: unknown) { const value = normalizeSchedule(parseSchedule(scheduleSchema, input)); return { nextTimes: nextTimes({ ...value, cron: automationCron(value) }) } }
  admit(id: string, revision: number | undefined, source: 'manual' | 'schedule', key: string, time: number, version?: NativeAutomationVersion, authorize?: () => Promise<void>) {
    return this.serialize(async () => {
      const receipt = await this.admitNow(id, revision, source, key, time, version, authorize)
      if (source === 'schedule' && Date.now() - time > AUTOMATION_MISFIRE_MS) {
        const d = await this.store.get<AutomationDefinition>('automations', id)
        if (d && (version ? version.scheduleGeneration === d.scheduleGeneration && version.executionRevision === d.executionRevision : revision === d.revision)) await this.recoverRecent(d)
      }
      return receipt
    })
  }
  private async admitNow(id: string, revision: number | undefined, source: 'manual' | 'schedule', key: string, time: number, version?: NativeAutomationVersion, authorize?: () => Promise<void>, approval?: string) {
    const dispatchSession = this.hooks.dispatchSession
    const result = await this.hooks.critical(async () => {
      await authorize?.()
      let reviewed: AutomationDefinition | undefined
      const claimed = await this.repository.claim({ automationId: id, revision, source, key, scheduledAt: time, ...version }, async d => {
        if (this.closing || this.backingUp) return '应用正在退出或备份'
        if (source === 'manual' && revision !== undefined && revision !== d.revision) return '任务已修改，请核对后重新运行'
        try {
          const scope = await this.hooks.validate(d)
          if (approval) {
            if (source !== 'manual' || !dispatchSession || !isEmployeeSchedule(d) || approval !== scheduleApproval(d, scope, key)) throw new Error('任务或执行设置已变化，请重新确认')
            reviewed = { ...d, authorizedFingerprint: scope }
          } else if (scope !== d.authorizedFingerprint) {
            throw new Error(isEmployeeSchedule(d) ? '执行配置或权限已变更，请点击「立即运行」核对' : '员工或会话权限已变更，请编辑保存任务后重新启用')
          }
        } catch (error) { return { reason: error instanceof Error ? error.message : String(error), attention: 'authorization' as const } }
      }, this.hooks.prepareConversation, this.hooks.busy, async d => reviewed ?? this.hooks.executionDefinition?.(d) ?? d, Boolean(dispatchSession))
      if (!claimed.session || !dispatchSession) return claimed
      const { definition, conversation, commit } = claimed.session
      let receipt: AutomationOccurrence | undefined
      let committing = false
      try {
        await dispatchSession(definition, claimed.occurrence, conversation, async (message, records) => {
          committing = true
          receipt = await commit(message, records)
        })
        if (!receipt) throw new Error('定时消息未提交')
      } catch (error) {
        if (committing) throw error
        receipt = await commit(undefined, [], error instanceof Error ? error.message : String(error))
      }
      return { created: true, occurrence: receipt, dispatch: undefined }
    })
    let o = result.occurrence
    if (o.deletedAt) {
      if (source === 'manual') throw new Error('本次执行记录已删除，请发起新的运行')
      return structuredClone(o)
    }
    this.occurrences.set(o.id, o)
    const current = await this.store.get<AutomationDefinition>('automations', id)
    if (current?.onceConsumedAt) { await this.sync(current); if (this.definitions.get(id)?.sync !== 'synced') this.scheduleSync() }
    if (!result.created) return structuredClone(o)
    if (result.dispatch) o = await this.dispatchOccurrence(o, result.dispatch)
    this.hooks.changed(); this.hooks.notify(); this.observe(); return structuredClone(o)
  }
  private async recoverRecent(d: AutomationDefinition) {
    if (this.closing || this.backingUp || !isEmployeeSchedule(d)) return
    const at = recentScheduleTime(d, Date.now())
    if (at !== undefined) await this.admitNow(d.id, d.revision, 'schedule', `reconcile:${d.id}:${d.scheduleGeneration}:${at}`, at, { executionRevision: d.executionRevision, scheduleGeneration: d.scheduleGeneration })
  }
  /** Only startup scans recurring schedules. Normal chat events check one-off appointments as before. */
  private async recoverDue(includeRecurring = false) {
    for (const d of this.definitions.values()) {
      if (this.closing || this.backingUp) return
      if (includeRecurring) await this.recoverRecent(d)
      const at = Date.parse(d.onceAt ?? '')
      if (d.frequency !== 'once' || !d.enabled || d.deletedAt || d.onceConsumedAt || !Number.isFinite(at) || at > Date.now()) continue
      await this.admitNow(d.id, d.revision, 'schedule', `once-reconcile:${d.id}:${d.scheduleGeneration}`, at, { executionRevision: d.executionRevision, scheduleGeneration: d.scheduleGeneration })
    }
  }
  private async dispatchOccurrence(o: AutomationOccurrence, intent?: import('@boai/shared/domain/automations').AutomationDispatch) {
    if (o.status === 'admitted' && intent?.definition && intent.origin) {
      try {
        if (intent.definition.taskKind === 'monitor') {
          if (!this.hooks.readMonitor) throw new Error('监控数据读取不可用')
          o = await this.hooks.critical(async () => {
            if (await this.hooks.validate(intent.definition!) !== intent.definition!.authorizedFingerprint) throw new Error('监控授权已变化')
            return this.repository.beginMonitor(o.id)
          })
          this.occurrences.set(o.id, o)
          const controller = new AbortController(), entry = { controller, task: Promise.resolve() }
          this.monitors.set(o.id, entry)
          entry.task = this.executeMonitor(o, intent.definition, controller.signal).catch(error => { this.error = String(error); this.observe() })
        } else {
          await this.hooks.dispatch(intent.definition, o, intent.origin, async (message, records) => {
            o = await this.repository.commitDispatch(o.id, message, records); this.occurrences.set(o.id, o)
          })
          if ((o as AutomationOccurrence).status !== 'running') throw new Error('自动化消息未完成事务投递')
        }
      } catch (error) {
        o = await this.repository.updateOccurrence(o.id, o.stateVersion, { status: 'failed', deliveryStatus: 'unknown', reason: String(error), finishedAt: new Date().toISOString() }) ?? o
        this.occurrences.set(o.id, o)
      }
    }
    return o
  }
  private async drainQueue() {
    if (this.closing || this.backingUp) return
    for (const queued of [...this.occurrences.values()].filter(o => o.status === 'queued').sort(compareQueuedOccurrences)) {
      if (this.closing || this.backingUp) break
      const active = [...this.occurrences.values()].filter(o => activeOccurrence.has(o.status))
      if (active.length >= MAX_ACTIVE_AUTOMATIONS) break
      if (active.some(o => sharesTaskExecutor(o, queued)) || this.hooks.busy(queued.conversationId)) continue
      // The transaction repeats every capacity check; this projection only avoids reads while busy.
      const ready = await this.hooks.critical(() => this.repository.startQueued(queued.id, async d => {
        if (await this.hooks.validate(d) !== d.authorizedFingerprint) throw new Error('员工或会话权限已变更，请核对任务')
      }, this.hooks.busy))
      if (!ready) continue
      this.occurrences.set(ready.occurrence.id, ready.occurrence)
      await this.dispatchOccurrence(ready.occurrence, ready.dispatch)
      this.hooks.changed(); this.hooks.notify()
    }
  }
  private async executeMonitor(started: AutomationOccurrence, definition: AutomationDefinition, signal: AbortSignal) {
    let read: AutomationMonitorRead
    try { signal.throwIfAborted(); read = await this.hooks.readMonitor!(definition, signal) }
    catch (error) { read = { error: error instanceof Error ? error.message : String(error) } }
    await this.serialize(() => this.hooks.critical(async () => {
      // The reader has actually exited. A stop can now release its slot, never sooner.
      this.monitors.delete(started.id)
      await this.refresh()
      const current = this.occurrences.get(started.id)
      if (!current || !isOngoingOccurrence(current.status)) return
      let saved: AutomationOccurrence | undefined
      try {
        if (current.cancellationRequestedAt || this.closing) saved = await this.repository.updateOccurrence(current.id, current.stateVersion, { status: current.cancellationRequestedAt ? 'cancelled' : 'interrupted', deliveryStatus: 'unknown', reason: current.reason ?? '应用退出；监控不会自动重放', finishedAt: new Date().toISOString(), modelCalls: 0, usageIncomplete: false })
        else {
          if (await this.hooks.validate(definition) !== definition.authorizedFingerprint) throw new Error('监控授权已变化，本次不推进检查点')
          saved = await this.repository.completeMonitor(current.id, started.stateVersion, read)
        }
      } catch (error) {
        saved = await this.repository.updateOccurrence(current.id, current.stateVersion, { status: 'failed', deliveryStatus: 'unknown', reason: String(error), finishedAt: new Date().toISOString(), modelCalls: 0, usageIncomplete: false })
      }
      if (saved) this.occurrences.set(saved.id, saved)
      this.hooks.changed(); this.hooks.notify(); this.hooks.capacityAvailable?.()
    }))
  }

  observe() {
    // Startup changes cannot drain the queue before recovery has classified old dispatches.
    if (!this.initialized || this.closing) return
    if (this.observing) { this.observeAgain = true; return }
    this.observing = true
    void this.serialize(async () => { await this.hooks.critical(() => this.reconcile()); await this.recoverDue(); await this.drainQueue() }).catch(error => { this.error = String(error) }).finally(() => { this.observing = false; if (this.observeAgain) { this.observeAgain = false; this.observe() } })
  }
  private async reconcile(recovery = false) {
    await this.refresh()
    for (const o of this.occurrences.values()) {
        if (o.status === 'queued') continue
        if (o.taskKind === 'monitor') {
          if (!isOngoingOccurrence(o.status) || this.monitors.has(o.id)) continue
          const saved = await this.repository.updateOccurrence(o.id, o.stateVersion, { status: o.cancellationRequestedAt ? 'cancelled' : 'needs_review', deliveryStatus: 'unknown', reason: o.reason ?? '监控读取已退出但结果未完成提交；需核对，不会自动重读', finishedAt: new Date().toISOString(), modelCalls: 0, usageIncomplete: false })
          if (saved) { this.occurrences.set(o.id, saved); this.hooks.changed(); this.hooks.notify(); this.hooks.capacityAvailable?.() }
          continue
        }
        if (!isOngoingOccurrence(o.status) && !(recovery && o.status === 'interrupted')) continue
        const update = await this.hooks.inspect(o)
        if (!update) continue
        // Only already committed, fully settled results can close a crash window. Never restart work here.
        if (recovery && update.status !== 'completed' && update.status !== 'cancelled') {
          update.status = o.status; update.finishedAt = o.finishedAt; update.reason = o.reason
          if (update.deliveryStatus === 'pending') update.deliveryStatus = 'unknown'
        }
        const next = { ...o, ...update }
        if (!isOngoingOccurrence(next.status) && next.deliveryStatus === 'pending') next.deliveryStatus = 'unknown'
        if (JSON.stringify(next) === JSON.stringify(o)) continue
        const saved = await this.repository.updateOccurrence(o.id, o.stateVersion, next)
        if (!saved) continue
        this.occurrences.set(o.id, saved)
        if (activeOccurrence.has(o.status) && !activeOccurrence.has(saved.status)) this.hooks.capacityAvailable?.()
        this.hooks.changed()
        this.hooks.notify()
        if (!recovery && hasEmployeeTaskResult(saved) && !hasEmployeeTaskResult(o)) await this.hooks.taskResult?.(saved)
    }
  }
  actOnMessageQueue(input: ConversationQueueAction) {
    return this.serialize(async () => {
      await this.hooks.critical(async () => {
        if (this.closing || this.backingUp) throw new Error('服务正在退出或备份')
        const receipt = await this.store.transaction(async tx => {
          const room = await tx.get<Conversation>('conversations', input.conversationId)
          if (!room?.employeeTaskId || room.mergedInto || room.channel || !await tx.get('agentTasks', room.employeeTaskId)) throw new Error('任务会话已不可用')
          return prepareQueueAction(tx, input, async () => {
            const o = await tx.get<AutomationOccurrence>('automationOccurrences', input.id)
            const dispatch = await tx.get<import('@boai/shared/domain/automations').AutomationDispatch>('automationDispatches', input.id)
            if (!o || o.deletedAt || o.conversationId !== room.id || o.taskId !== room.employeeTaskId || o.status !== 'queued' || o.stateVersion !== input.expectedRevision || dispatch?.status !== 'pending') throw new Error('消息已开始执行或队列已变化，请刷新后操作')
            const all = await tx.list<AutomationOccurrence>('automationOccurrences')
            const targets = input.action === 'send-now' ? all.filter(other => other.id !== o.id && other.conversationId === room.id && !other.deletedAt && other.status !== 'queued' && isOngoingOccurrence(other.status)).map(other => other.id) : []
            const next = input.action === 'remove' ? { ...o, stateVersion: o.stateVersion + 1, status: 'cancelled' as const, cancellationCause: 'user' as const, cancellationRequestedAt: new Date().toISOString(), finishedAt: new Date().toISOString(), reason: '用户移除排队消息' } : { ...o, stateVersion: o.stateVersion + 1, queueOrder: Math.min(0, ...all.filter(other => other.status === 'queued').map(other => other.queueOrder ?? 0)) - 1 }
            if (input.action === 'remove') {
              await tx.put({ collection: 'automationDispatches', id: o.id, value: { ...dispatch, status: 'failed' } })
              await syncEmployeeTask(tx, next)
            }
            await tx.put({ collection: 'automationOccurrences', id: o.id, value: next })
            return targets
          })
        })
        if (receipt.applied) return
        await this.refresh()
        for (const target of receipt.targets) {
          const o = this.occurrences.get(target)
          if (!o || !isOngoingOccurrence(o.status) || o.status === 'queued') continue
          const stopped = await this.repository.updateOccurrence(o.id, o.stateVersion, { status: 'cancelling', cancellationCause: 'user', cancellationRequestedAt: o.cancellationRequestedAt ?? new Date().toISOString(), reason: '用户立即发送另一条排队消息' })
          if (!stopped) throw new Error('当前执行已变化，请重试核对原操作')
          this.occurrences.set(stopped.id, stopped)
          await this.hooks.cancel(stopped, { endWaiting: true })
        }
        await this.reconcile()
        await finishQueueAction(this.store, input, receipt)
        this.hooks.changed(); this.hooks.notify()
      })
      this.observe()
      return { accepted: true as const }
    })
  }
  stop(id: string, reason = '用户停止本次执行', request?: { authorize(): Promise<void>; expectedStateVersion: number }) {
    return this.serialize(async () => {
      await this.hooks.critical(async () => {
        await request?.authorize()
        await this.refresh(); const o = this.occurrences.get(id)
        if (!o || !isOngoingOccurrence(o.status)) return
        if (request && o.status !== 'cancelling' && o.stateVersion !== request.expectedStateVersion) throw new Error('本次执行已变化，请读取最新记录后停止')
        if (o.status === 'queued') {
          const cancelled = await this.repository.updateOccurrence(id, o.stateVersion, { status: 'cancelled', cancellationCause: 'user', cancellationRequestedAt: new Date().toISOString(), finishedAt: new Date().toISOString(), deliveryStatus: 'unknown', reason })
          if (cancelled) this.occurrences.set(id, cancelled)
          this.hooks.changed(); this.hooks.notify(); return
        }
        const saved = await this.repository.updateOccurrence(id, o.stateVersion, { status: 'cancelling', cancellationCause: o.cancellationCause ?? 'user', cancellationRequestedAt: o.cancellationRequestedAt ?? new Date().toISOString(), reason })
        if (!saved) return
        this.occurrences.set(id, saved)
        if (saved.taskKind === 'monitor') this.monitors.get(id)?.controller.abort(new Error(reason))
        else await this.hooks.cancel(saved)
        await this.reconcile()
        this.hooks.changed()
      })
    })
  }
  async beforeBackup() {
    if (this.syncTimer && !this.native) await this.serialize(() => this.synchronize())
    await this.tail; await this.refresh()
    if ([...this.occurrences.values()].some(o => activeOccurrence.has(o.status))) throw new Error('自动化正在执行，请先停止本次运行')
    this.backingUp = true; clearTimeout(this.syncTimer); this.syncTimer = undefined; await this.native?.stop()
  }
  async backup(path: string) { await this.native?.backup(join(path, 'automation-mastra.sqlite')) }
  async afterBackup() { this.backingUp = false; this.observe(); if (!this.closing) { await this.native?.start(); if ([...this.definitions.values()].some(d => d.sync !== 'synced')) this.scheduleSync() } }
  async close() { this.closing = true; clearTimeout(this.syncTimer); for (const entry of this.monitors.values()) entry.controller.abort(new Error('应用正在退出')); await this.tail; await Promise.all([...this.monitors.values()].map(entry => entry.task)); await this.native?.close() }
}
