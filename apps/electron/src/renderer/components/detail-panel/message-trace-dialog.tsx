/*
 * [INPUT]: One employee run and its ordered thinking phases and tool observations.
 * [OUTPUT]: A per-turn waterfall with recorded timing and tool details loaded on selection.
 * [POS]: Chat trace dialog using the assistant-ui TraceWaterfall element and the BOAI execution content reader.
 */
import { useContext, useEffect, useState, type RefObject } from 'react'
import type { AgentRun } from '@boai/shared/domain'
import type { ExecutionEvidence } from '@boai/shared/domain/execution'
import type { DesktopApi } from '@boai/shared/ipc'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { X } from '@/components/icons'
import { TraceWaterfall, type TraceSpan } from '@/components/ui/trace-waterfall'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ExecutionContentContext } from './ExecutionVirtualList'
import { readExecutionEvidence } from './execution-content'
import { ReasoningRow } from './execution-feed'
import { isThinkingStep } from './message-timeline'
import { messageToolItem, messageToolLabel, messageToolStatus } from './message-tool-label'

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {}
}

function DetailField({ label, value }: { label: string; value: unknown }) {
  if (value === undefined || value === null) return null
  return <details className="trace-payload soft-divider-top" open><summary>{label}</summary>
    <pre>{typeof value === 'string' ? value : JSON.stringify(value, null, 2)}</pre>
  </details>
}

function ToolDetails({ api, run, event }: { api: DesktopApi; run: AgentRun; event: ExecutionEvidence }) {
  const cache = useContext(ExecutionContentContext)
  const [full, setFull] = useState<ExecutionEvidence>()
  const [failed, setFailed] = useState(false), [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!event.deferred) return
    let mounted = true
    const read = () => readExecutionEvidence(api, run, event, true)
    const pending = cache ? cache.load(`tool:${run.id}:${event.id}:${event.revision}`, read) : read()
    void pending.then(value => { if (mounted) setFull(value) }).catch(() => { if (mounted) setFailed(true) })
    return () => { mounted = false }
  }, [api, cache, run.id, event, attempt])
  if (failed) return <Button variant="link" size="sm" onClick={() => { setFailed(false); setAttempt(n => n + 1) }}>工具详情读取失败，重试</Button>
  if (event.deferred && !full) return <div role="status" className="text-xs text-muted-foreground">正在读取工具详情…</div>
  const source = full ?? event, item = messageToolItem(source), payload = record(source.payload)
  const result = item.aggregatedOutput ?? item.output ?? item.result ?? payload.result
  const error = item.error ?? payload.error
  const resultLabel = messageToolStatus(source) === 'failed' && error === undefined ? '错误' : '结果'
  return <>
    <DetailField label="参数" value={item.arguments ?? item.input ?? item.command} />
    <DetailField label={resultLabel} value={result} />
    <DetailField label="错误" value={error} />
  </>
}

export function MessageTraceDialog({ api, run, steps, open, onOpenChange, triggerRef }: {
  api: DesktopApi; run: AgentRun; steps: ExecutionEvidence[]; open: boolean
  onOpenChange(open: boolean): void; triggerRef?: RefObject<HTMLButtonElement | null>
}) {
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent data-slot="message-trace-dialog" data-run-id={run.id} finalFocus={triggerRef} className="max-h-[85vh] overflow-y-auto p-0 sm:max-w-xl">
      <MessageTraceTimeline key={run.id} api={api} run={run} steps={steps} />
    </DialogContent>
  </Dialog>
}

function MessageTraceTimeline({ api, run, steps }: { api: DesktopApi; run: AgentRun; steps: ExecutionEvidence[] }) {
  const [selectedId, setSelectedId] = useState<string>()
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())
  const rootId = `run:${run.id}`, start = Date.parse(run.createdAt)
  const finish = Date.parse(run.finishedAt ?? '')
  const duration = Number.isFinite(finish) && finish >= start ? finish - start : undefined
  const spanByOperation = new Map<string, TraceSpan>()
  const parents = new Set<string>(), hidden = new Set<string>()
  const evidenceById = new Map<string, ExecutionEvidence>()
  const spans: TraceSpan[] = [{
    id: rootId, name: run.agentName, depth: 0, startMs: 0, durationMs: duration,
    status: run.status === 'completed' ? 'completed' : run.status === 'failed' ? 'failed' : 'stopped',
  }]
  let totalMs = duration ?? 0
  // Evidence is in first-observed order. Tools use explicit observations; thinking ends at the next observed phase.
  for (const event of steps) {
    const timing = event.observedTiming
    const at = Date.parse(timing?.startedAt ?? timing?.finishedAt ?? event.createdAt)
    const end = Date.parse(timing?.finishedAt ?? '')
    const status = isThinkingStep(event) ? 'recorded' : messageToolStatus(event)
    const parent = event.parentId ? spanByOperation.get(event.parentId) : undefined
    const span: TraceSpan = {
      id: event.id, name: isThinkingStep(event) ? '思考' : messageToolLabel(event), depth: (parent?.depth ?? 0) + 1,
      startMs: Number.isFinite(at - start) ? Math.max(0, at - start) : 0,
      durationMs: timing?.startedAt && end >= at ? end - at : undefined,
      status: status === 'running' ? 'stopped' : status,
    }
    const parentId = parent?.id ?? rootId
    parents.add(parentId)
    if (collapsed.has(parentId) || hidden.has(parentId)) hidden.add(span.id)
    totalMs = Math.max(totalMs, span.startMs + (span.durationMs ?? 0))
    spanByOperation.set(event.canonical?.operationId ?? event.id, span)
    evidenceById.set(event.id, event)
    if (!hidden.has(span.id)) spans.push(span)
  }
  return <TraceWaterfall spans={spans} totalMs={totalMs} visibleCount={spans.length} className="max-w-none border-0 bg-transparent"
    heading={<DialogTitle className="text-sm">执行轨迹</DialogTitle>}
    renderRow={(span, row) => {
      const event = evidenceById.get(span.id)
      const name = event ? (event.canonical?.toolName || String(messageToolItem(event).name ?? span.name)) : span.name
      const selected = selectedId === span.id
      return <Popover open={selected} onOpenChange={open => setSelectedId(previous => open ? span.id : previous === span.id ? undefined : previous)}>
        <PopoverTrigger nativeButton={false} render={row} aria-label={`查看节点 ${name}`} aria-description={`${span.name} · ${statusLabels[span.status]}`}
          className="cursor-pointer rounded-sm hover:bg-muted/50 focus-visible:outline-ring" />
        <PopoverContent side="bottom" align="start" sideOffset={4} className="trace-span-popover" style={{ width: 'min(480px, calc(100vw - 32px))', maxHeight: 'min(60vh, 480px)' }} aria-label="节点详情">
          {selected && <section className="trace-span-detail">
            <div className="trace-span-heading"><strong>{name}</strong><Button variant="ghost" size="icon-sm" aria-label="关闭节点详情" onClick={() => setSelectedId(undefined)}><X /></Button></div>
            <p className="field-hint">{statusLabels[span.status]}</p>
            {parents.has(span.id) && <Button variant="link" size="sm" aria-expanded={!collapsed.has(span.id)} onClick={() => {
              setCollapsed(previous => {
                const next = new Set(previous)
                if (next.has(span.id)) next.delete(span.id)
                else next.add(span.id)
                return next
              })
              setSelectedId(undefined)
            }}>{collapsed.has(span.id) ? '展开子步骤' : '收起子步骤'}</Button>}
            {event && isThinkingStep(event) ? <ReasoningRow api={api} run={run} event={event} working={false} active={false} defaultExpanded /> : event ? <ToolDetails key={event.id + ':' + event.revision} api={api} run={run} event={event} /> : <>
              <DetailField label="开始" value={new Date(run.createdAt).toLocaleString('zh-CN')} />
              <DetailField label="结束" value={run.finishedAt && new Date(run.finishedAt).toLocaleString('zh-CN')} />
              <DetailField label="错误" value={run.error} />
            </>}
          </section>}
        </PopoverContent>
      </Popover>
    }} />
}

const statusLabels: Record<TraceSpan['status'], string> = {
  completed: '已完成', failed: '失败', running: '执行中', stopped: '已停止', skipped: '已跳过', recorded: '已记录',
}
