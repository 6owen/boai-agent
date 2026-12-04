/*
 * [OUTPUT]: 正文块按原始 ID 原位更新，发布回执与仍在路上的增量共用一个气泡。时间位于底部信息行最左侧。
 * [OUTPUT]: 运行状态由本轮生命周期决定，公开文本和工具步骤独立显示；终态摘要可打开执行轨迹。
 * [INPUT]: Claude 的公开文本块、工具活动与已发布的聊天消息。
 * [OUTPUT]: 逐块显示消息，默认收起工具，并在同一入口呈现当前动作或完成时的步数与时长。
 * [POS]: 普通 Claude 私聊的正文与执行过程。
 */
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { AgentRun } from '@boai/shared/domain'
import type { ExecutionEvidence } from '@boai/shared/domain/execution'
import type { DesktopApi } from '@boai/shared/ipc'
import { buildLiveExecutionProgress, type ExecutionStep } from '@boai/shared/rovai'
import { Markdown } from '@/components/common/markdown'
import { ChevronRight } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { ExecutionNarration } from './ExecutionNarration'
import { ExecutionContentContext } from './ExecutionVirtualList'
import type { ExecutionContentCache } from './execution-content-cache'
import { ToolRow } from './execution-feed'
import { claudeToolItem, claudeToolLabel, claudeToolStatus } from './claude-tool-label'
import { ClaudeTraceDialog } from './claude-trace-dialog'
import { useClaudeReplyEvidence } from './use-claude-reply-evidence'

function stepFor(event: ExecutionEvidence, runId: string): ExecutionStep {
  if (!event.deferred) {
    const original = buildLiveExecutionProgress([event], runId, { textMode: 'complete', includePublicResults: true }).items.find(item => item.kind === 'tool')
    if (original) return original.step
  }
  const canonical = event.canonical
  const domain = canonical?.activityDomain ?? 'tool'
  return {
    id: canonical?.operationId ?? event.id, title: claudeToolLabel(event), status: claudeToolStatus(event), activityDomain: domain,
    iconKind: domain === 'shell' ? 'terminal' : domain === 'file' ? 'file' : domain === 'web' ? 'web' : 'tool',
    toolName: canonical?.toolName ?? null, credibility: canonical?.credibility ?? 'unknown',
    publicCommand: null, publicResult: null, detail: '',
  }
}

function Bubble({ children, published }: { children: ReactNode; published?: boolean }) {
  return <div data-published-reply={published || undefined} className="message-card soft-card w-fit max-w-full self-start"><div className="message-bubble markdown">{children}</div></div>
}

function activityLabel(status: AgentRun['status'], current: ExecutionEvidence | undefined, thinking: boolean) {
  switch (status) {
    case 'queued': return '等待执行资源'
    case 'waiting_approval': return '等待批准'
    case 'running':
      if (current) return `正在${claudeToolLabel(current)}…`
      return thinking ? '思考中…' : '正在处理…'
    case 'failed': return '处理失败'
    case 'cancelled': return '已停止'
    case 'interrupted': return '已中断'
  }
}

function elapsed(run: AgentRun) {
  if (!run.finishedAt) return undefined
  const duration = Date.parse(run.finishedAt) - Date.parse(run.createdAt)
  return Number.isFinite(duration) && duration >= 0 ? `${Math.round(duration / 1000)} 秒` : undefined
}

function LiveSteps({ id, api, run, tools }: { id: string; api: DesktopApi; run: AgentRun; tools: ExecutionEvidence[] }) {
  const list = useRef<HTMLOListElement>(null)
  const following = useRef(true)
  useLayoutEffect(() => {
    if (following.current && list.current) list.current.scrollTop = list.current.scrollHeight
  }, [tools])
  return <ol id={id} ref={list} data-slot="claude-steps-list" aria-label="实时执行步骤" tabIndex={0}
    className="m-0 max-h-40 list-none overflow-y-auto overscroll-contain border-l border-border py-0 pl-2"
    onScroll={event => {
      const { scrollHeight, scrollTop, clientHeight } = event.currentTarget
      following.current = scrollHeight - scrollTop - clientHeight < 4
    }}>
    {tools.map(event => <li key={event.id}><ToolRow api={api} run={run} step={stepFor(event, run.id)} evidence={[event]} /></li>)}
  </ol>
}

export function ClaudeReplyFeed({ api, run, active, thinking = false, cache, stop, finalReply, publishedReplyText, publishedTexts, timestamp, activityAvatar, renderMessage }: {
  api: DesktopApi; run: AgentRun; active: boolean; thinking?: boolean; cache: ExecutionContentCache
  timestamp?: ReactNode; activityAvatar?: ReactNode; renderMessage?(bubbles: ReactNode, openTrace?: (trigger: HTMLButtonElement) => void): ReactNode
  stop?: ReactNode; finalReply?: ReactNode; publishedReplyText?: string; publishedTexts?: string[]
}) {
  const { root, events, error, retry } = useClaudeReplyEvidence(api, run, active)
  const [expandedRun, setExpandedRun] = useState<string>()
  const [trace, setTrace] = useState<{ runId: string; open: boolean }>()
  useEffect(() => {
    if (!active) setTrace(undefined)
  }, [active])
  const traceTrigger = useRef<HTMLButtonElement>(null)
  const listId = useId()
  const { texts, tools } = useMemo(() => {
    const texts: ExecutionEvidence[] = [], operations = new Map<string, ExecutionEvidence>()
    for (const event of events) {
      if (event.eventType === 'agent.text.block') texts.push(event)
      else if (event.eventType.startsWith('activity.')) {
        const type = claudeToolItem(event).type
        if (!['reasoning', 'agentMessage', 'userMessage', 'plan'].includes(String(type))) operations.set(event.canonical?.operationId ?? event.id, event)
      }
    }
    return { texts, tools: [...operations.values()] }
  }, [events])
  const live = ['queued', 'running', 'waiting_approval'].includes(run.status)
  const current = [...tools].reverse().find(event => event.canonical ? event.canonical.phase !== 'terminal' : event.eventType === 'activity.started')
  const preview = (event?: ExecutionEvidence) => String((event?.payload as { text?: string } | null)?.text ?? '')
  const showText = (text: string) => Boolean(text.trim()) && !publishedTexts?.includes(text.trim())
  const state = live && run.cancellation ? '正在停止…' : activityLabel(run.status, current, thinking)
  const expanded = live && expandedRun === run.id
  const failures = tools.filter(tool => claudeToolStatus(tool) === 'failed').length
  const summary = live ? state : [
    state, tools.length ? `${tools.length} 个步骤` : undefined,
    failures ? `${failures} 个失败` : undefined, tools.length || state ? elapsed(run) : undefined,
  ].filter(Boolean).join(' · ')
  const labelStyle = run.status === 'running' && !run.cancellation ? 'truncate shimmer' : 'truncate'
  const openTrace = (trigger: HTMLButtonElement) => {
    traceTrigger.current = trigger
    setTrace({ runId: run.id, open: true })
  }
  const latest = texts.at(-1)
  const published = finalReply ? publishedReplyText?.trim() : undefined
  const [longMatch, setLongMatch] = useState<{ id: string; revision: ExecutionEvidence['revision']; text: string }>()
  const matchBody = useCallback((event: ExecutionEvidence, text: string) => {
    if (typeof published !== 'string' || published !== text.trim()) return
    setLongMatch(previous => previous?.id === event.id && previous.revision === event.revision && previous.text === published
      ? previous : { id: event.id, revision: event.revision, text: published })
  }, [published])
  // An explicit send_message can publish its block before Claude continues speaking.
  const matchesPublished = (event: ExecutionEvidence) => published && (preview(event).trim() === published
    || (longMatch?.id === event.id && longMatch.revision === event.revision && longMatch.text === published))
  // The message snapshot and evidence subscription can deliver the same final block in either order.
  const exactMatch = published ? [...texts].reverse().find(matchesPublished) : undefined
  const tail = preview(latest).trim()
  const lastIsGrowingReply = latest && published && tail && published.startsWith(tail)
    && latest.sequence >= (tools.at(-1)?.sequence ?? 0)
  const publishedBlock = exactMatch || (lastIsGrowingReply ? latest : undefined)
  const bubbles = <div className="flex min-w-0 max-w-full flex-col items-start gap-2">
    {texts.map(event => <ExecutionNarration key={event.id} api={api} run={run} evidence={event}
      preview={preview(event)} onBodyReady={matchBody} renderText={text => {
        if (event === publishedBlock) return <Bubble published>{finalReply}</Bubble>
        return showText(text) ? <Bubble><Markdown>{text}</Markdown></Bubble> : null
      }} />)}
    {finalReply && !publishedBlock && <Bubble published>{finalReply}</Bubble>}
  </div>
  return <ExecutionContentContext value={cache}><div ref={root} className="min-w-0">
    {renderMessage ? renderMessage(bubbles, !live && tools.length > 0 ? openTrace : undefined) : <div className="message-content">{bubbles}</div>}
    {error && <Button variant="link" size="sm" title={error} onClick={retry}>步骤读取失败，重试</Button>}
    {run.error && <details className="text-xs text-muted-foreground"><summary>错误详情</summary><pre className="whitespace-pre-wrap break-words">{run.error}</pre></details>}
    <div className="message-steps" data-live={live || undefined} data-unsuccessful={!live && state ? true : undefined}>
      {(live || timestamp || summary) && <div className={live ? 'message-activity' : 'message-meta message-meta-bottom'} data-slot={summary ? 'claude-steps-status' : undefined}>
        {!live && timestamp}
        {live && activityAvatar && <span className="message-activity-avatar">{activityAvatar}</span>}
        {tools.length > 0 ? <button type="button"
          aria-haspopup={live ? undefined : 'dialog'} aria-expanded={live ? expanded : undefined}
          aria-controls={expanded ? listId : undefined} aria-describedby={listId + '-summary'}
          aria-label={live ? (expanded ? '收起执行步骤' : '查看执行步骤') : '查看执行轨迹'}
          data-slot="claude-steps-toggle" onClick={event => {
            if (live) setExpandedRun(expanded ? undefined : run.id)
            else openTrace(event.currentTarget)
          }}
          className="inline-flex min-w-0 items-center gap-1 text-left font-normal hover:text-foreground focus-visible:outline-ring">
          <span id={listId + '-summary'} role={live ? 'status' : undefined} className={labelStyle}>{summary}</span>
          <ChevronRight aria-hidden="true" className={expanded ? 'size-3 shrink-0 rotate-90' : 'size-3 shrink-0'} />
        </button> : summary && <span role="status" className={labelStyle}>{summary}</span>}
        {stop}
      </div>}
      {expanded && <LiveSteps id={listId} api={api} run={run} tools={tools} />}
      {!live && trace?.runId === run.id && <ClaudeTraceDialog api={api} run={run} tools={tools} open={trace.open && active}
        onOpenChange={open => setTrace({ runId: run.id, open })} triggerRef={traceTrigger} />}
    </div>
  </div></ExecutionContentContext>
}
