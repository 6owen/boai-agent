/*
 * [INPUT]: A chat turn and its observed reasoning and tool activity.
 * [OUTPUT]: A stable live activity summary and flat step list, with timing in the finished trace.
 */
import { useId, type ReactNode } from 'react'
import type { AgentRun } from '@boai/shared/domain'
import type { ExecutionEvidence } from '@boai/shared/domain/execution'
import type { DesktopApi } from '@boai/shared/ipc'
import { buildLiveExecutionProgress, type ExecutionStep } from '@boai/shared/rovai'
import { ChevronRight } from '@/components/icons'
import { messageToolLabel, messageToolStatus } from './message-tool-label'
import { isThinkingStep } from './message-timeline'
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

export function MessageStepsMeta({ api, run, steps, live, active, thinking, replying, state, timestamp, stop, openTrace }: {
  api: DesktopApi; run: AgentRun; steps: ExecutionEvidence[]; live: boolean; active: boolean; thinking: boolean; replying: boolean
  state?: string; timestamp?: ReactNode; stop?: ReactNode; openTrace(trigger: HTMLButtonElement): void
}) {
  const [expanded, setExpanded] = useExecutionRetainedState(`message-steps:${run.id}`, false)
  const [errorExpanded, setErrorExpanded] = useExecutionRetainedState(`message-error:${run.id}`, false)
  const errorId = useId()
  const showError = !live && !!run.error
  const listId = useId()
  const tools = steps.filter(event => !isThinkingStep(event))
  const current = [...tools].reverse().find(event => messageToolStatus(event) === 'running')
  const last = steps.at(-1)
  const failed = tools.filter(event => messageToolStatus(event) === 'failed').length
  const searches = tools.filter(event => messageToolLabel(event).startsWith('搜索网页')).length
  const showingThought = thinking || Boolean(last && isThinkingStep(last) && !replying)
  const hasSteps = steps.length > 0
  const startedAt = Date.parse(run.createdAt)
  const showList = live && expanded && hasSteps
  let activity = state
  if (live && !activity) {
    if (current) activity = `正在${messageToolLabel(current)}…`
    else if (showingThought) activity = '思考中…'
    else if (replying) activity = '正在回复…'
    else if (last) activity = `${messageToolLabel(last)} · 等待继续`
    else activity = '等待员工响应…'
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
  return <div className="message-steps" data-live={live || undefined} data-error-expanded={showError && errorExpanded || undefined} data-unsuccessful={!live && state ? true : undefined}>
    <div className="message-meta message-meta-bottom" data-slot="message-steps-status">
      {!live && timestamp}
      {steps.length > 0 ? <button type="button" data-slot="message-steps-toggle" className="message-step-toggle"
        aria-label={live ? `${expanded ? '收起' : '展开'}执行步骤：${activity}` : '查看执行轨迹'}
        aria-expanded={live ? expanded : undefined} aria-controls={showList ? listId : undefined} aria-haspopup={live ? undefined : 'dialog'}
        onClick={event => live ? setExpanded(!expanded) : openTrace(event.currentTarget)}>
        {summary}<ChevronRight aria-hidden="true" className={`message-step-chevron size-3 shrink-0 ${showList ? 'rotate-90' : ''}`} />
      </button> : activityLabel}
      {showError && <button type="button" className="message-step-toggle shrink-0" aria-expanded={errorExpanded} aria-controls={errorId}
        onClick={() => setErrorExpanded(!errorExpanded)}>错误详情<ChevronRight aria-hidden="true" className={`size-3 ${errorExpanded ? 'rotate-90' : ''}`} /></button>}
      {live && <span className="message-step-stop">{stop}</span>}
    </div>
    {showError && <pre id={errorId} hidden={!errorExpanded} className="mt-1 whitespace-pre-wrap break-words text-xs text-muted-foreground">{run.error}</pre>}
    {showList && <ol id={listId} data-slot="message-steps-list" aria-label="执行步骤明细" className="message-step-list">
      {steps.map(event => {
        const activeStep = isThinkingStep(event) ? showingThought && event === last : live && messageToolStatus(event) === 'running'
        return <li key={event.canonical?.operationId ?? event.id}>
          {isThinkingStep(event) ? <ReasoningRow api={api} run={run} event={event} working={activeStep} active={live} defaultExpanded={false} /> : <ToolRow api={api} run={run} step={stepFor(event, run.id)} evidence={[event]} />}
        </li>
      })}
    </ol>}
  </div>
}
