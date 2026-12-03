/*
 * [INPUT]: One Claude run and its ordered public tool observations.
 * [OUTPUT]: A per-turn waterfall with recorded timing and tool details loaded on selection.
 * [POS]: Chat trace dialog sharing the conversation trace tree and execution content reader.
 */
import { useContext, useEffect, useState, type RefObject } from 'react'
import type { AgentRun } from '@boai/shared/domain'
import type { ExecutionEvidence } from '@boai/shared/domain/execution'
import type { DesktopApi } from '@boai/shared/ipc'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { X } from '@/components/icons'
import { TraceTimeline, type TimelineNode } from '@/pages/conversations/-components/trace-detail'
import { ExecutionContentContext } from './ExecutionVirtualList'
import { readExecutionEvidence } from './execution-content'
import { claudeToolItem, claudeToolLabel, claudeToolStatus } from './claude-tool-label'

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
  const source = full ?? event, item = claudeToolItem(source), payload = record(source.payload)
  const result = item.aggregatedOutput ?? item.output ?? item.result ?? payload.result
  const error = item.error ?? payload.error
  const resultLabel = claudeToolStatus(source) === 'failed' && error === undefined ? '错误' : '结果'
  return <>
    <DetailField label="参数" value={item.arguments ?? item.input ?? item.command} />
    <DetailField label={resultLabel} value={result} />
    <DetailField label="错误" value={error} />
  </>
}

export function ClaudeTraceDialog({ api, run, tools, open, onOpenChange, triggerRef }: {
  api: DesktopApi; run: AgentRun; tools: ExecutionEvidence[]; open: boolean
  onOpenChange(open: boolean): void; triggerRef?: RefObject<HTMLButtonElement | null>
}) {
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent data-slot="claude-trace-dialog" data-run-id={run.id} finalFocus={triggerRef} className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
      <DialogTitle>执行轨迹</DialogTitle>
      <ClaudeTraceTimeline key={run.id} api={api} run={run} tools={tools} />
    </DialogContent>
  </Dialog>
}

function ClaudeTraceTimeline({ api, run, tools }: { api: DesktopApi; run: AgentRun; tools: ExecutionEvidence[] }) {
  const root = `run:${run.id}`, at = Date.parse(run.createdAt)
  const nodes: TimelineNode[] = [{
    id: root, name: run.agentName, kind: '本次执行', at,
    status: run.status === 'completed' ? 'completed' : run.status === 'failed' ? 'failed' : 'stopped',
    durationMs: run.finishedAt ? Date.parse(run.finishedAt) - at : undefined,
    details: close => <section className="trace-span-detail">
      <div className="trace-span-heading"><strong>{run.agentName}</strong><Button variant="ghost" size="icon-sm" aria-label="关闭节点详情" onClick={close}><X /></Button></div>
      <DetailField label="开始" value={new Date(run.createdAt).toLocaleString('zh-CN')} />
      <DetailField label="结束" value={run.finishedAt && new Date(run.finishedAt).toLocaleString('zh-CN')} />
      <DetailField label="错误" value={run.error} />
    </section>,
  }]
  const operations = new Map(tools.map(event => [event.canonical?.operationId ?? event.id, event]))
  for (const event of tools) {
    const parent = event.parentId ? operations.get(event.parentId) : undefined
    const item = claudeToolItem(event)
    const name = event.canonical?.toolName || String(item.name ?? '工具')
    const status = claudeToolStatus(event)
    const timing = event.observedTiming
    const at = Date.parse(timing?.startedAt ?? timing?.finishedAt ?? event.createdAt)
    nodes.push({
      id: event.id, parentId: parent && parent.sequence < event.sequence ? parent.id : root,
      name, label: claudeToolLabel(event), kind: name, status: status === 'running' ? 'stopped' : status, at,
      durationMs: timing?.startedAt && timing.finishedAt ? Date.parse(timing.finishedAt) - at : undefined,
      details: close => <section className="trace-span-detail">
        <div className="trace-span-heading"><strong>{name}</strong><Button variant="ghost" size="icon-sm" aria-label="关闭节点详情" onClick={close}><X /></Button></div>
        <ToolDetails key={event.id + ':' + event.revision} api={api} run={run} event={event} />
      </section>,
    })
  }
  return <TraceTimeline nodes={nodes} />
}
