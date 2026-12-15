/*
 * [OUTPUT]: 唤醒后只核对补跑窗口内、当前配置生效后的最近周期时刻。
 * [OUTPUT]: 工作流 ID 和单次 cron 投影不依赖运行时引擎。
 * [OUTPUT]: 日期与时区计算沿 shared/domain/calendar。
 * [OUTPUT]: 会话队列和调度准入使用同一持久顺序；执行器容量单独判断。
 * [OUTPUT]: 单次日程共用确定性本地时间解析、预览和目标时刻匹配；cron仅为唯一原生时钟的内部映射。
 * [OUTPUT]: 只按同一任务session或同一定时计划互斥；同员工独立任务可并发，原总容量和原生循环保持。
 * [OUTPUT]: 取消自动化固定执行时限；旧时间预算取消仅由本人显式继续恢复，原occurrence、预算计账、容量与人工停止门禁保持。
 * [OUTPUT]: 手动无时钟、小时按分钟、月按日期及开始日期共用预览与真实触发校验。
 * [INPUT]: 显式时区、周期规则、实际触发时刻与版本。
 * [OUTPUT]: 工作日/星期多选统一校验、规范化 cron 和纯预览；共用日历匹配/预览、稳定手动/周期身份与等待/取消退出占用与准入容量常量。
 * [POS]: 自动化时间和身份的确定性策略；不启动周期时钟。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { createZonedMinuteFormatter, isValidTimeZone } from '@boai/shared/domain/calendar'
import { createHash } from 'node:crypto'
import { Cron } from 'croner'
import { z } from 'zod'
import { ScheduleError, scheduleInstant } from '@boai/shared/domain/schedules'
import type { AutomationDefinition, AutomationInput, AutomationOccurrence, OccurrenceStatus } from '@boai/shared/domain/automations'

export const BEHAVIOR_WORKFLOW = 'boai-agent-behavior-dispatch-v1'
export const AUTOMATION_WORKFLOW='boai-automation-dispatch-v1'
/** Mastra computes the successor before publishing the current fire. A finite cron alone loses its last fire. */
export function nativeScheduleCron(d: Pick<AutomationDefinition, 'frequency' | 'cron' | 'startsOn' | 'time'>) {
  if (d.frequency !== 'once') return d.cron
  if (!d.startsOn) throw new ScheduleError('MISSING_FIELD', '单次预约缺少执行日期。', ['trigger.date'])
  const year = Number(d.startsOn.slice(0, 4)), month = Number(d.startsOn.slice(5, 7)), day = Number(d.startsOn.slice(8))
  const [hour, minute] = d.time.split(':').map(Number)
  let successor = year + 1
  // Feb 29 must survive non-leap centuries too. This slot is a clock cursor, never another business appointment.
  while (successor <= 9999) {
    const date = new Date(Date.UTC(successor, month - 1, day))
    if (date.getUTCMonth() === month - 1 && date.getUTCDate() === day) break
    successor++
  }
  if (successor > 9999) throw new ScheduleError('UNSUPPORTED_SCHEDULE', '执行日期超出原生调度可表示范围。', ['trigger.date'])
  return `0 ${minute} ${hour} ${day} ${month} * ${year},${successor}`
}

export const AUTOMATION_MISFIRE_MS = 10 * 60_000
export const MAX_ACTIVE_AUTOMATIONS = 2
export const activeOccurrence = new Set<OccurrenceStatus>(['admitted', 'running', 'waiting_approval', 'cancelling'])
/** Serialize a session or recurring plan, not every independent task owned by an employee. */
export function sharesTaskExecutor(a: AutomationOccurrence, b: AutomationOccurrence) {
  return a.conversationId === b.conversationId || a.automationId === b.automationId
}
const hash = (...parts: (string | number)[]) => createHash('sha256').update(JSON.stringify(parts)).digest('hex')

export const scheduleSchema = z.object({ frequency: z.enum(['manual', 'once', 'hourly', 'daily', 'weekly', 'monthly']), onceAt: z.iso.datetime().optional(), startsOn: z.iso.date().optional(), dayOfMonth: z.number().int().min(1).max(31).optional(), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, '请填写有效的执行时间'), weekday: z.number().int().min(0).max(6), daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1, '请至少选择一个星期').max(7).optional(), timezone: z.string().min(1).max(100).refine(isValidTimeZone, '无效 IANA 时区') }).strict()
type Schedule = Pick<AutomationInput, 'time' | 'frequency' | 'weekday' | 'daysOfWeek' | 'timezone' | 'startsOn' | 'dayOfMonth' | 'onceAt'>
export function normalizeSchedule<T extends Schedule>(input: T): T {
  if (input.frequency !== 'once') return { ...input, onceAt: undefined }
  if (!input.startsOn) throw new ScheduleError('MISSING_FIELD', '单次定时请填写执行日期。', ['trigger.date'])
  return { ...input, onceAt: new Date(scheduleInstant(input.startsOn, input.time, input.timezone)).toISOString() }
}
export function scheduleDays(input: Pick<AutomationInput, 'frequency' | 'weekday' | 'daysOfWeek'>) {
  return input.frequency !== 'weekly' ? [0, 1, 2, 3, 4, 5, 6] : [...new Set(input.daysOfWeek ?? [input.weekday])].sort((a, b) => a - b)
}
export function automationCron(input: Pick<Schedule, 'time' | 'frequency' | 'weekday' | 'daysOfWeek' | 'dayOfMonth' | 'startsOn'>) {
  if (input.frequency === 'manual') return ''
  const [hour, minute] = input.time.split(':').map(Number)
  if (input.frequency === 'hourly') return `${minute} * * * *`
  if (input.frequency === 'monthly') return `${minute} ${hour} ${input.dayOfMonth ?? Number(input.startsOn?.slice(8) ?? 1)} * *`
  if (input.frequency === 'once') {
    if (!input.startsOn) throw new ScheduleError('MISSING_FIELD', '单次定时请填写执行日期。', ['trigger.date'])
    // The installed Mastra scheduler/Croner accepts seven parts, including the explicit year.
    return `0 ${minute} ${hour} ${Number(input.startsOn.slice(8))} ${Number(input.startsOn.slice(5, 7))} * ${Number(input.startsOn.slice(0, 4))}`
  }
  return `${minute} ${hour} * * ${input.frequency === 'daily' ? '*' : scheduleDays(input).join(',')}`
}

export function calendarSlot(time: number, timezone: string) {
  if (!Number.isSafeInteger(time) || !Number.isFinite(new Date(time).getTime())) throw new Error('无法验证调度触发时间')
  return createZonedMinuteFormatter(timezone)(time)
}

export function matchesSchedule(d: Schedule, time: number) {
  if (d.frequency === 'manual') return false
  if (d.frequency === 'once') return Date.parse(d.onceAt ?? '') === time
  return matchesRecurringSlot(d, calendarSlot(time, d.timezone))
}

function matchesRecurringSlot(d: Schedule, slot: string) {
  if (d.startsOn && slot.slice(0, 10) < d.startsOn) return false
  if (d.frequency === 'hourly') return slot.slice(-2) === d.time.slice(-2)
  if (d.frequency === 'monthly') return slot.endsWith(d.time) && Number(slot.slice(8, 10)) === (d.dayOfMonth ?? Number(d.startsOn?.slice(8) ?? 1))
  return slot.endsWith(d.time) && scheduleDays(d).includes(new Date(`${slot.slice(0, 10)}T00:00:00Z`).getUTCDay())
}

/** Mastra can advance from an overdue cursor straight to tomorrow. Check at most eleven real minutes, including across DST. */
export function recentScheduleTime(d: AutomationDefinition, now: number) {
  if (!d.enabled || d.deletedAt || d.frequency === 'manual' || d.frequency === 'once' || d.sync !== 'synced') return
  const earliest = Math.max(now - AUTOMATION_MISFIRE_MS, Date.parse(d.scheduleEffectiveAt))
  const format = createZonedMinuteFormatter(d.timezone)
  for (let at = Math.floor(now / 60_000) * 60_000; at >= earliest; at -= 60_000) {
    if (matchesRecurringSlot(d, format(at))) return at
  }
}

export function nextTimes(d: Schedule & Pick<AutomationDefinition, 'cron'> & { onceConsumedAt?: string }, count = 5, after = new Date()) {
  if (d.frequency === 'manual') return []
  if (d.frequency === 'once') {
    const at = Date.parse(d.onceAt ?? '')
    return !d.onceConsumedAt && at > after.getTime() && count > 0 ? [new Date(at).toISOString()] : []
  }
  const cron = new Cron(d.cron, { timezone: d.timezone, paused: true }), slots = new Set<string>(), result: string[] = []
  if (!(count > 0)) return result
  const formatSlot = createZonedMinuteFormatter(d.timezone)
  // Start at a safe UTC lower bound for the requested local date, including UTC+14.
  let previous = d.startsOn ? new Date(Math.max(after.getTime(), Date.parse(d.startsOn + 'T00:00:00Z') - 14 * 3600_000 - 1)) : after
  // A DST gap can be returned by the clock as a shifted local time. Admission and preview both reject it.
  for (let attempts = 0; result.length < count && attempts < 400; attempts++) {
    const date = cron.nextRun(previous)
    if (!date) break
    previous = date
    const slot = formatSlot(date.getTime())
    if (!matchesRecurringSlot(d, slot) || slots.has(slot)) continue
    slots.add(slot); result.push(date.toISOString())
  }
  return result
}

export const manualIdentity = (automationId: string, requestId: string) => hash('manual', automationId, requestId)
export const scheduleIdentity = (automationId: string, generation: number, timezone: string, slot: string) => hash('schedule', automationId, generation, timezone, slot)
export const nativeAlias = (runId: string) => hash('native', runId)
/** Conservative migration guard, never presented as a reconstructed historical version. */
export const historicalSlotAlias = (automationId: string, timezone: string, slot: string) => hash('historical-slot', automationId, timezone, slot)
