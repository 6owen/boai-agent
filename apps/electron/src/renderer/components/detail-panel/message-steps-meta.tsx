/*
 * [INPUT]: 员工运行或尚无运行的中断轮次、思考与工具活动。
 * [OUTPUT]: 普通聊天和任务共用时间、步骤、错误详情浮层。无步骤时点失败状态即可查看原因。
 * [POS]: 员工回复下方的实时摘要与轨迹入口。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { useId, type ReactNode } from 'react'
import type { AgentRun, DiscussionTurn } from '@boai/shared/domain'
import type { ExecutionEvidence } from '@boai/shared/domain/execution'
import type { DesktopApi } from '@boai/shared/ipc'
import { buildLiveExecutionProgress, type ExecutionStep } from '@boai/shared/rovai'
import { ChevronRight } from '@/components/icons'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { messageToolLabel, messageToolStatus } from './message-tool-label'
import { employeeReceivedMessage, isThinkingStep } from './message-timeline'
import { ReasoningRow, ToolRow } from './execution-feed'
import { useExecutionRetainedState } from './ExecutionVirtualList'

function stepFor(event: ExecutionEvidence, runId: string): ExecutionStep {
  const title = messageToolLabel(event)
  if (!event.deferred) {
    const original = buildLiveExecutionProgress([event], runId, { textMode: 'complete', includePublicResults: true }).items.find(item => item.kind === 'tool')
    if (original) return title.startsWith('搜索网页') ? { ...original.step, title } : original.step
  }
  const canonical = event.canonical
  const domain = canonical?.activityDomain ?? 'tool'
  return {
    id: canonical?.operationId ?? event.id, title, status: messageToolStatus(event), activityDomain: domain,
    iconKind: domain === 'shell' ? 'terminal' : domain === 'file' ? 'file' : domain === 'web' ? 'web' : 'tool',
    toolName: canonical?.toolName ?? null, credibility: canonical?.credibility ?? 'unknown',
    publicCommand: null, publicResult: null, detail: '',
  }
}

function seconds(start: number, end: number) {
  return Number.isFinite(end - start) && end >= start ? `${Math.round((end - start) / 1000)} 秒` : undefined
}

export function MessageStepsMeta({ api, run, steps = [], live = false, active, thinking, replying, state, timestamp, stop, openTrace, errorDetails }: {
  api: DesktopApi; run: AgentRun | DiscussionTurn; steps?: ExecutionEvidence[]; live?: boolean; active?: boolean; thinking?: boolean; replying?: boolean
  state?: string; timestamp?: ReactNode; stop?: ReactNode; openTrace?(trigger: HTMLButtonElement): void; errorDetails?: ReactNode
}) {
  const [expanded, setExpanded] = useExecutionRetainedState(`message-steps:${run.id}`, false)
  const listId = useId()
  const tools = steps.filter(event => !isThinkingStep(event))
  const current = [...tools].reverse().find(event => messageToolStatus(event) === 'running')
  const last = steps.at(-1)
  const failed = tools.filter(event => messageToolStatus(event) === 'failed').length
  const searches = tools.filter(event => messageToolLabel(event).startsWith('搜索网页')).length
  const showingThought = thinking || Boolean(last && isThinkingStep(last) && !replying)
  const hasSteps = steps.length > 0
  const reason = 'agentId' in run ? run.error : run.reason
  const error = !live && (reason?.trim() || (run.status === 'failed' || run.status === 'interrupted' ? '未记录具体原因。' : undefined))
  const startedAt = Date.parse(run.createdAt)
  const showList = live && expanded && hasSteps
  let activity = state
  if (live && !activity && 'agentId' in run) {
    if (current) activity = `正在${messageToolLabel(current)}…`
    else if (showingThought) activity = '思考中…'
    else if (replying) activity = '正在回复…'
    else if (last) activity = `${messageToolLabel(last)} · 等待继续`
    else activity = employeeReceivedMessage(run) ? '正在处理…' : '等待员工响应…'
  }
  const duration = !live && seconds(startedAt, Date.parse(run.finishedAt ?? ''))
  const shimmer = active && live ? 'shimmer' : ''
  const activityLabel = activity && <span className={`message-step-activity truncate ${shimmer}`} role={live || !hasSteps ? 'status' : undefined}>{activity}{!live && !hasSteps && duration && ` · ${duration}`}</span>
  const summary = <>
    {activityLabel}
    {steps.length > 0 && <span className={`message-step-count ${shimmer}`}>{steps.length} 个步骤</span>}
    {failed > 0 && <span className={`message-step-failures text-destructive ${shimmer}`}>{failed} 个失败</span>}
    {live && searches > 1 && <span className={`message-step-searches ${shimmer}`}>搜索 {searches} 次</span>}
    {(steps.length > 0 || !live && state) && duration && <span className="tabular-nums">{duration}</span>}
  </>
  return <div className="message-steps" data-live={live || undefined} data-unsuccessful={!live && state ? true : undefined}
    data-interrupted-turn-id={run.status === 'interrupted' ? ('agentId' in run ? run.turnId : run.id) : undefined}>
    <div className="message-meta message-meta-bottom" data-slot="message-steps-status">
      {!live && timestamp}
      {steps.length > 0 ? <button type="button" data-slot="message-steps-toggle" className="message-step-toggle"
        aria-label={live ? `${expanded ? '收起' : '展开'}执行步骤：${activity}` : '查看执行轨迹'}
        aria-expanded={live ? expanded : undefined} aria-controls={showList ? listId : undefined} aria-haspopup={live ? undefined : 'dialog'}
        onClick={event => live ? setExpanded(!expanded) : openTrace?.(event.currentTarget)}>
        {summary}<ChevronRight aria-hidden="true" className={`message-step-chevron size-3 shrink-0 ${showList ? 'rotate-90' : ''}`} />
      </button> : !error && activityLabel}
      {error && <Popover>
        <PopoverTrigger data-slot="message-error-trigger" className="message-step-toggle group shrink-0">
          {!hasSteps && activityLabel}
          错误详情<ChevronRight aria-hidden="true" className="size-3 group-aria-expanded:rotate-90" />
        </PopoverTrigger>
        <PopoverContent align="start" aria-label="错误详情"
          className="w-fit max-w-[min(24rem,var(--available-width))] max-h-[min(18rem,var(--available-height))] overflow-y-auto">
          <p className="m-0 select-text whitespace-pre-wrap wrap-anywhere">{error}</p>
          {errorDetails}
        </PopoverContent>
      </Popover>}
      {live && <span className="message-step-stop">{stop}</span>}
    </div>
    {showList && 'agentId' in run && <ol id={listId} data-slot="message-steps-list" aria-label="执行步骤明细" className="message-step-list">
      {steps.map(event => {
        const activeStep = isThinkingStep(event) ? showingThought && event === last : live && messageToolStatus(event) === 'running'
        return <li key={event.canonical?.operationId ?? event.id}>
          {isThinkingStep(event) ? <ReasoningRow api={api} run={run} event={event} working={activeStep} active={live} defaultExpanded={false} /> : <ToolRow api={api} run={run} step={stepFor(event, run.id)} evidence={[event]} />}
        </li>
      })}
    </ol>}
  </div>
}
