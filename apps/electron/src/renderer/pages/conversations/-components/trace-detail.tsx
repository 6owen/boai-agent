/*
 * [OUTPUT]: 执行瀑布图复用调用树、共用时间轴与节点详情，单次时间观察只显示标记。
 * [INPUT]: 同一轮次的原生 Span、运行记录和员工筛选。
 * [OUTPUT]: Codex外部阶段标为本机Agent，不将其伪装为Mastra内部模型调用。
 * [OUTPUT]: Trace折叠箭头固定12px并旋转，节点标签保留打开详情职责；可折叠调用树、相对时间线及锚定节点的浮层输入输出详情；未结束节点保留真实状态。
 * [POS]: 会话执行过程视图；不将 Span 完成解释为业务交付。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { useState, type ReactNode } from 'react'
import type { AgentRun } from '@boai/shared/domain'
import type { StoredTraceSpan } from '@boai/shared/domain/traces'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { ChevronRight, X } from '@/components/icons'

const phaseLabels: Record<string, string> = { decision: '参与判断', execution: '回复与执行', memory: '记忆整理', report: '整理汇报' }
const typeLabels: Record<string, string> = { agent_run: '员工运行', model_generation: '模型调用', model_step: '模型步骤', model_inference: '模型推理', tool_call: '工具调用', generic: '请求数据', external_agent: '本机 Agent' }
const duration = (ms: number) => ms < 1000 ? `${Math.max(0, Math.round(ms))} ms` : `${(ms / 1000).toFixed(2)} s`

export interface TimelineNode {
  id: string
  parentId?: string
  name: string
  label?: string
  kind: string
  status: 'completed' | 'failed' | 'running' | 'stopped' | 'skipped' | 'recorded'
  at: number
  durationMs?: number
  details(close: () => void): ReactNode
}

export function TraceDetail({ spans, runs }: { spans: StoredTraceSpan[]; runs: AgentRun[] }) {
  let end = -Infinity
  const nodes = spans.map((span): TimelineNode => {
    const run = runs.find(value => value.id === span.runId)
    if (!span.endedAt && run?.finishedAt) end = Math.max(end, Date.parse(run.finishedAt))
    return {
      id: span.id, parentId: span.parentSpanId && `${span.traceId}:${span.parentSpanId}`, name: span.name,
      label: !span.parentSpanId && run ? `${run.agentName} · ${phaseLabels[run.phase ?? 'execution'] ?? run.phase}` : span.name,
      kind: typeLabels[span.spanType] ?? span.spanType, at: Date.parse(span.startedAt),
      durationMs: span.endedAt ? Date.parse(span.endedAt) - Date.parse(span.startedAt) : undefined,
      status: span.error ? 'failed' : span.endedAt ? 'completed' : run && ['completed', 'failed', 'interrupted', 'cancelled'].includes(run.status) ? 'recorded' : 'running',
      details: close => <SpanDetails span={span} close={close} />,
    }
  })
  return <TraceTimeline nodes={nodes} windowEnd={end} />
}

const statusLabel: Record<TimelineNode['status'], string> = {
  completed: '已完成', failed: '失败', running: '执行中', stopped: '已停止', skipped: '已跳过', recorded: '已记录',
}

export function TraceTimeline({ nodes, windowEnd = -Infinity }: { nodes: TimelineNode[]; windowEnd?: number }) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set()), [selectedId, setSelectedId] = useState<string>()
  const children = new Map<string, TimelineNode[]>()
  const ids = new Set(nodes.map(node => node.id))
  let start = Infinity, end = windowEnd
  for (const node of [...nodes].sort((a, b) => a.at - b.at)) {
    if (Number.isFinite(node.at)) {
      start = Math.min(start, node.at)
      end = Math.max(end, node.at + (node.durationMs ?? 0))
    }
    const parent = node.parentId && ids.has(node.parentId) ? node.parentId : ''
    const siblings = children.get(parent)
    if (siblings) siblings.push(node)
    else children.set(parent, [node])
  }
  const total = Math.max(0, end - start)
  const toggle = (id: string) => setCollapsed(previous => {
    const next = new Set(previous)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })
  const rows = (node: TimelineNode, depth: number): ReactNode => {
    const nested = children.get(node.id) ?? []
    const offset = (node.at - start) / (total || 1) * 100
    const elapsed = node.durationMs !== undefined && Number.isFinite(node.durationMs) && node.durationMs >= 0 ? node.durationMs : undefined
    const isCollapsed = collapsed.has(node.id)
    const showDetails = (open: boolean) => setSelectedId(previous => open ? node.id : previous === node.id ? undefined : previous)
    return <div key={node.id}>
      <div className="trace-row" data-selected={selectedId === node.id} data-node-id={node.id} data-status={node.status}>
        <Button variant="ghost" size="icon-sm" className="trace-toggle" disabled={!nested.length}
          aria-label={`${isCollapsed ? '展开' : '收起'} ${node.name}`} aria-expanded={nested.length ? !isCollapsed : undefined}
          onClick={() => toggle(node.id)}>
          {nested.length ? <ChevronRight size={12} className={`transition-transform duration-200 motion-reduce:transition-none${isCollapsed ? '' : ' rotate-90'}`} />
            : <span className={`status-dot ${node.status}`} />}
        </Button>
        <Popover open={selectedId === node.id} onOpenChange={showDetails}>
          <PopoverTrigger render={<Button variant="ghost" size="content" className="trace-node" aria-label={`查看节点 ${node.name}`}
            aria-description={`${node.label ?? node.kind} · ${statusLabel[node.status]}`} />}>
            <span className="trace-node-name" title={node.name} style={{ paddingLeft: Math.min(depth, 6) * 10 }}>
              {node.label ?? node.name}<small>{statusLabel[node.status]} · {node.kind}</small>
            </span>
            <span className="trace-bar-track" aria-hidden="true">{Number.isFinite(offset) && <span
              className={`trace-bar${node.status === 'failed' ? ' is-error' : ''}`} data-point={elapsed === undefined || undefined}
              style={{ left: `clamp(0px, ${offset}%, calc(100% - 2px))`, width: elapsed === undefined ? '2px' : `${elapsed / (total || 1) * 100}%` }} />}
            </span>
            <small className="trace-duration" title={elapsed === undefined ? '未记录完整起止时间' : undefined}>
              {elapsed !== undefined ? duration(elapsed) : node.status === 'running' ? '执行中' : '—'}
            </small>
          </PopoverTrigger>
          <PopoverContent side="bottom" align="start" sideOffset={4} className="trace-span-popover" aria-label="节点详情"
            style={{ width: 'min(560px, calc(100vw - 32px))', maxHeight: 'min(640px, calc(100vh - 32px))' }}>
            {selectedId === node.id && node.details(() => setSelectedId(undefined))}
          </PopoverContent>
        </Popover>
      </div>
      {!collapsed.has(node.id) && nested.map(child => rows(child, depth + 1))}
    </div>
  }
  return <section className="trace-view" aria-label="调用树与时间线">
    <div className="trace-summary"><span>{nodes.length} 个节点</span><span>{duration(total)}</span></div>
    {total > 0 && <div className="trace-axis" aria-hidden="true"><span>0 s</span><span>{duration(total / 2)}</span><span>{duration(total)}</span></div>}
    <div className="trace-tree">{(children.get('') ?? []).map(node => rows(node, 0))}</div>
  </section>
}

function SpanDetails({ span, close }: { span: StoredTraceSpan; close(): void }) {
  return <section className="trace-span-detail">
      <div className="trace-span-heading"><strong>{span.name}</strong><Button variant="ghost" size="icon-sm" aria-label="关闭节点详情" onClick={close}><X /></Button></div>
      <p className="field-hint">{typeLabels[span.spanType] ?? span.spanType} · {span.error ? '发生错误' : span.endedAt ? '已结束' : '未记录结束'}</p>
      {(['input', 'output', 'attributes', 'metadata', 'error'] as const).filter(field => field !== 'error' || span.error).map(field => <details className="trace-payload soft-divider-top" key={field} open={field === 'input' || field === 'output' || field === 'error'}><summary>{{ input: '输入', output: '输出', attributes: '调用信息', metadata: '上下文', error: '错误' }[field]}</summary><pre>{JSON.stringify(span[field], null, 2) ?? '未提供'}</pre></details>)}
      <details className="trace-payload soft-divider-top"><summary>原始节点</summary><pre>{JSON.stringify(span, null, 2)}</pre></details>
    </section>
}
