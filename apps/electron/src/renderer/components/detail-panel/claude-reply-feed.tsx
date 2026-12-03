/*
 * [OUTPUT]: 运行中的动作在消息下方展开；结束后的步数、失败数与耗时打开同一轮的执行轨迹。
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

export function ClaudeReplyFeed({ api, run, active, cache, stop, finalReply, publishedReplyText, publishedTexts, timestamp, activityAvatar, renderMessage }: {
  api: DesktopApi; run: AgentRun; active: boolean; cache: ExecutionContentCache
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
  const state = run.status === 'waiting_approval' ? '等待批准' : run.status === 'queued' ? '等待执行资源'
    : run.status === 'failed' ? '处理失败' : ['cancelled', 'interrupted'].includes(run.status) ? '已停止'
    : live ? (current ? `正在${claudeToolLabel(current)}` : '正在处理') : undefined
  const expanded = live && expandedRun === run.id
  const failures = tools.filter(tool => claudeToolStatus(tool) === 'failed').length
  const summary = live ? state : [
    state, tools.length ? `${tools.length} 个步骤` : undefined,
    failures ? `${failures} 个失败` : undefined, tools.length ? elapsed(run) : undefined,
  ].filter(Boolean).join(' · ')
  const openTrace = (trigger: HTMLButtonElement) => {
    traceTrigger.current = trigger
    setTrace({ runId: run.id, open: true })
  }
  const hasStatus = Boolean(summary)
  const latest = texts.at(-1)
  const preview = (event?: ExecutionEvidence) => String((event?.payload as { text?: string } | null)?.text ?? '')
  const showText = (text: string) => Boolean(text.trim()) && !publishedTexts?.includes(text.trim())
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
  const earlierPublished = finalReply && !(latest && matchesPublished(latest))
    ? [...texts.slice(0, -1)].reverse().find(matchesPublished)?.id : undefined
  const latestReply = earlierPublished ? undefined : finalReply
  const bubbles = <div className="flex min-w-0 max-w-full flex-col items-start gap-2">
    {texts.slice(0, -1).map(event => <ExecutionNarration key={event.id} api={api} run={run} evidence={event}
      preview={preview(event)} onBodyReady={matchBody} renderText={text => event.id === earlierPublished
        ? <Bubble published>{finalReply}</Bubble> : showText(text) ? <Bubble><Markdown>{text}</Markdown></Bubble> : null} />)}
    <ExecutionNarration key="latest" api={api} run={run} evidence={latest} preview={preview(latest)} onBodyReady={matchBody} renderText={text => {
      const show = showText(text)
      return <>
        {show && latestReply && <Bubble key="commentary"><Markdown>{text}</Markdown></Bubble>}
        {(latestReply || show) && <Bubble key="reply" published={Boolean(latestReply)}>{latestReply || <Markdown>{text}</Markdown>}</Bubble>}
      </>
    }} />
  </div>
  return <ExecutionContentContext value={cache}><div ref={root} className="min-w-0">
    {renderMessage ? renderMessage(bubbles, !live && tools.length > 0 ? openTrace : undefined) : <div className="message-content">{bubbles}</div>}
    {error && <Button variant="link" size="sm" title={error} onClick={retry}>步骤读取失败，重试</Button>}
    {run.error && <details className="text-xs text-muted-foreground"><summary>错误详情</summary><pre className="whitespace-pre-wrap break-words">{run.error}</pre></details>}
    <div className="message-steps" data-live={live || undefined}>
      {(timestamp || hasStatus) && <div className="message-meta message-meta-bottom" data-slot={hasStatus ? 'claude-steps-status' : undefined}>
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
          <span id={listId + '-summary'} className="truncate">{summary}</span>
          <ChevronRight aria-hidden="true" className={expanded ? 'size-3 shrink-0 rotate-90' : 'size-3 shrink-0'} />
        </button> : state && <span role="status">{state}</span>}
        {stop}
        {timestamp}
      </div>}
      {expanded && <LiveSteps id={listId} api={api} run={run} tools={tools} />}
      {!live && trace?.runId === run.id && <ClaudeTraceDialog api={api} run={run} tools={tools} open={trace.open && active}
        onOpenChange={open => setTrace({ runId: run.id, open })} triggerRef={traceTrigger} />}
    </div>
  </div></ExecutionContentContext>
}
