/*
 * [INPUT]: A consecutive sequence of thinking phases and tool observations.
 * [OUTPUT]: An inline, independently expandable group with a persistent action summary.
 */
import { useEffect, useId, useState, type ReactNode } from 'react'
import type { AgentRun } from '@boai/shared/domain'
import type { ExecutionEvidence } from '@boai/shared/domain/execution'
import type { DesktopApi } from '@boai/shared/ipc'
import { buildLiveExecutionProgress, type ExecutionStep } from '@boai/shared/rovai'
import { ChevronRight } from '@/components/icons'
import { claudeToolLabel, claudeToolStatus } from './claude-tool-label'
import { isThinkingStep } from './claude-timeline'
import { ReasoningRow, ToolRow } from './execution-feed'
import { useExecutionRetainedState } from './ExecutionVirtualList'

function stepFor(event: ExecutionEvidence, runId: string): ExecutionStep {
  const title = claudeToolLabel(event)
  if (!event.deferred) {
    const original = buildLiveExecutionProgress([event], runId, { textMode: 'complete', includePublicResults: true }).items.find(item => item.kind === 'tool')
    if (original) return title.startsWith('搜索网页') ? { ...original.step, title } : original.step
  }
  const canonical = event.canonical
  const domain = canonical?.activityDomain ?? 'tool'
  return {
    id: canonical?.operationId ?? event.id, title, status: claudeToolStatus(event), activityDomain: domain,
    iconKind: domain === 'shell' ? 'terminal' : domain === 'file' ? 'file' : domain === 'web' ? 'web' : 'tool',
    toolName: canonical?.toolName ?? null, credibility: canonical?.credibility ?? 'unknown',
    publicCommand: null, publicResult: null, detail: '',
  }
}

function seconds(start: number, end: number) {
  return Number.isFinite(end - start) && end >= start ? `${Math.round((end - start) / 1000)} 秒` : undefined
}

export function ClaudeStepGroup({ api, run, steps, live, tail, thinking, override, avatar, stop }: {
  api: DesktopApi; run: AgentRun; steps: ExecutionEvidence[]; live: boolean; tail: boolean
  thinking: boolean; override?: string; avatar?: ReactNode; stop?: ReactNode
}) {
  const [expanded, setExpanded] = useExecutionRetainedState(`claude-group:${run.id}:${steps[0]!.canonical?.operationId ?? steps[0]!.id}`, false)
  const listId = useId()
  const tools = steps.filter(event => !isThinkingStep(event))
  const running = live ? tools.filter(event => claudeToolStatus(event) === 'running') : []
  const last = steps.at(-1)!
  const reasoning = tail && (thinking || isThinkingStep(last))
  const current = running.at(-1)
  const ticking = Boolean(current || reasoning)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!ticking) return
    setNow(Date.now())
    const clock = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(clock)
  }, [ticking])
  const failed = tools.filter(event => claudeToolStatus(event) === 'failed').length
  const searches = tools.filter(event => claudeToolLabel(event).startsWith('搜索网页')).length
  let description = tools.length === 0 ? '思考' : searches === tools.length ? `搜索了 ${searches} 次网页`
    : tools.length === 1 ? claudeToolLabel(tools[0]!) : `调用了 ${tools.length} 次工具`
  if (tail && override) description = override
  else if (reasoning && (isThinkingStep(last) || !current)) description = '思考中…'
  else if (current) description = `正在${claudeToolLabel(current)}…`
  else if (tail) description += ' · 等待 Claude 继续'
  const start = Date.parse(steps[0]!.observedTiming?.startedAt ?? '')
  const end = ticking ? now : steps.reduce((latest, step) => Math.max(latest, Date.parse(step.observedTiming?.finishedAt ?? step.updatedAt)), start)
  const duration = seconds(start, end)
  return <section className="claude-step-group min-w-0 max-w-full" aria-label="执行步骤">
    <div className={tail ? 'message-activity' : 'claude-step-heading'} data-slot={tail ? 'claude-steps-status' : undefined}>
      {tail && avatar && <span className="message-activity-avatar">{avatar}</span>}
      <button type="button" data-slot={tail ? 'claude-steps-toggle' : 'claude-group-toggle'} aria-expanded={expanded}
        aria-label={`${expanded ? '收起' : '展开'}执行步骤：${description}`} aria-controls={expanded ? listId : undefined}
        onClick={() => setExpanded(value => !value)} className="claude-step-toggle">
        <span role={tail ? 'status' : undefined} className="min-w-0 truncate" title={description}>{description}</span>
        {ticking && searches > 1 && <span className="shrink-0">搜索 {searches} 次</span>}
        {duration && <span className="shrink-0 tabular-nums">{duration}</span>}
        <span className="shrink-0">{steps.length} 个步骤</span>
        {failed > 0 && <span className="shrink-0 text-destructive">{failed} 次失败</span>}
        <ChevronRight aria-hidden="true" className={expanded ? 'size-3 shrink-0 rotate-90' : 'size-3 shrink-0'} />
      </button>
      {tail && stop}
    </div>
    {expanded && <ol id={listId} data-slot="claude-steps-list" aria-label="执行步骤明细" className="claude-step-tree">
      {steps.map(event => {
        const timer = event.observedTiming
        const activeStep = isThinkingStep(event) ? reasoning && event === last : live && claudeToolStatus(event) === 'running'
        const duration = seconds(Date.parse(timer?.startedAt ?? ''), activeStep ? now : Date.parse(timer?.finishedAt ?? ''))
        return <li key={event.canonical?.operationId ?? event.id}>
          {isThinkingStep(event) ? <ReasoningRow api={api} run={run} event={event} working={activeStep} active={live} defaultExpanded={false} /> : <ToolRow api={api} run={run} step={stepFor(event, run.id)} evidence={[event]} />}
          {duration && <span className="shrink-0 tabular-nums">{duration}</span>}
        </li>
      })}
    </ol>}
  </section>
}
