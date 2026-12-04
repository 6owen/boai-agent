/*
 * [OUTPUT]: 思考与工具分组穿插正文，各组独立展开。
 * [OUTPUT]: 正文块按原始 ID 原位更新，发布回执与仍在路上的增量共用一个气泡。时间位于底部信息行最左侧。
 * [OUTPUT]: 运行状态由本轮生命周期决定，公开文本和工具步骤独立显示；终态摘要可打开执行轨迹。
 * [INPUT]: Claude 的公开文本块、工具活动与已发布的聊天消息。
 * [OUTPUT]: 逐块显示消息，默认收起工具，并在同一入口呈现当前动作或完成时的步数与时长。
 * [POS]: 普通 Claude 私聊的正文与执行过程。
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { AgentRun } from '@boai/shared/domain'
import type { ExecutionEvidence } from '@boai/shared/domain/execution'
import type { DesktopApi } from '@boai/shared/ipc'
import { Markdown } from '@/components/common/markdown'
import { ChevronRight } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { ExecutionNarration } from './ExecutionNarration'
import { ExecutionContentContext } from './ExecutionVirtualList'
import type { ExecutionContentCache } from './execution-content-cache'
import { ClaudeStepGroup } from './claude-step-group'
import { claudeTimeline, isThinkingStep } from './claude-timeline'
import { claudeToolLabel, claudeToolStatus } from './claude-tool-label'
import { ClaudeTraceDialog } from './claude-trace-dialog'
import { useClaudeReplyEvidence } from './use-claude-reply-evidence'

function Bubble({ children, published }: { children: ReactNode; published?: boolean }) {
  return <div data-published-reply={published || undefined} className="message-card soft-card w-fit max-w-full self-start"><div className="message-bubble markdown">{children}</div></div>
}

function activityLabel(status: AgentRun['status']) {
  switch (status) {
    case 'queued': return '等待执行资源'
    case 'waiting_approval': return '等待批准'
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

export function ClaudeReplyFeed({ api, run, active, thinking = false, cache, stop, finalReply, publishedReplyText, publishedTexts, timestamp, activityAvatar, renderMessage }: {
  api: DesktopApi; run: AgentRun; active: boolean; thinking?: boolean; cache: ExecutionContentCache
  timestamp?: ReactNode; activityAvatar?: ReactNode; renderMessage?(bubbles: ReactNode, openTrace?: (trigger: HTMLButtonElement) => void): ReactNode
  stop?: ReactNode; finalReply?: ReactNode; publishedReplyText?: string; publishedTexts?: string[]
}) {
  const { root, events, error, retry } = useClaudeReplyEvidence(api, run, active)
  const [trace, setTrace] = useState<{ runId: string; open: boolean }>()
  useEffect(() => {
    if (!active) setTrace(undefined)
  }, [active])
  const traceTrigger = useRef<HTMLButtonElement>(null)
  const { texts, steps, sections } = useMemo(() => claudeTimeline(events, run.finishedAt), [events, run.finishedAt])
  const live = ['queued', 'running', 'waiting_approval'].includes(run.status)
  const lastSection = sections.at(-1)
  const current = [...steps].reverse().find(event => !isThinkingStep(event) && claudeToolStatus(event) === 'running')
  const preview = (event?: ExecutionEvidence) => String((event?.payload as { text?: string } | null)?.text ?? '')
  const showText = (text: string) => Boolean(text.trim()) && !publishedTexts?.includes(text.trim())
  const state = live && run.cancellation ? '正在停止…' : activityLabel(run.status)
  const failures = steps.filter(tool => !isThinkingStep(tool) && claudeToolStatus(tool) === 'failed').length
  const summary = live ? state ?? (current ? `正在${claudeToolLabel(current)}…` : thinking ? '思考中…' : texts.length ? '正在回复…' : '等待 Claude 响应…') : [
    state, steps.length ? `${steps.length} 个步骤` : undefined,
    failures ? `${failures} 个失败` : undefined, steps.length || state ? elapsed(run) : undefined,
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
    && latest.sequence >= (steps.at(-1)?.sequence ?? 0)
  const publishedBlock = exactMatch || (lastIsGrowingReply ? latest : undefined)
  const bubbles = <div className="flex min-w-0 max-w-full flex-col items-start gap-2">
    {sections.map(section => {
      if (section.kind === 'steps') return <ClaudeStepGroup key={'steps:' + section.id} api={api} run={run} steps={section.steps}
        live={live} tail={live && section === lastSection} thinking={thinking} override={state} avatar={activityAvatar} stop={stop} />
      const { event } = section
      return <ExecutionNarration key={event.id} api={api} run={run} evidence={event}
        preview={preview(event)} onBodyReady={matchBody} renderText={text => {
          if (event === publishedBlock) return <Bubble published>{finalReply}</Bubble>
          return showText(text) ? <Bubble><Markdown>{text}</Markdown></Bubble> : null
        }} />
    })}
    {finalReply && !publishedBlock && <Bubble published>{finalReply}</Bubble>}
  </div>
  return <ExecutionContentContext value={cache}><div ref={root} className="min-w-0">
    {renderMessage ? renderMessage(bubbles, !live && steps.length > 0 ? openTrace : undefined) : <div className="message-content">{bubbles}</div>}
    {error && <Button variant="link" size="sm" title={error} onClick={retry}>步骤读取失败，重试</Button>}
    {run.error && <details className="text-xs text-muted-foreground"><summary>错误详情</summary><pre className="whitespace-pre-wrap break-words">{run.error}</pre></details>}
    <div className="message-steps" data-live={live || undefined} data-unsuccessful={!live && state ? true : undefined}>
      {!(live && lastSection?.kind === 'steps') && (live || timestamp || summary) && <div className={live ? 'message-activity' : 'message-meta message-meta-bottom'} data-slot={summary ? 'claude-steps-status' : undefined}>
        {!live && timestamp}
        {live && activityAvatar && <span className="message-activity-avatar">{activityAvatar}</span>}
        {!live && steps.length > 0 ? <button type="button" aria-haspopup="dialog" aria-label="查看执行轨迹"
          data-slot="claude-steps-toggle" onClick={event => openTrace(event.currentTarget)}
          className="inline-flex min-w-0 items-center gap-1 text-left font-normal hover:text-foreground focus-visible:outline-ring">
          <span className="truncate">{summary}</span><ChevronRight aria-hidden="true" className="size-3 shrink-0" />
        </button> : summary && <span role="status" className={labelStyle}>{summary}</span>}
        {stop}
      </div>}
      {!live && trace?.runId === run.id && <ClaudeTraceDialog api={api} run={run} steps={steps} open={trace.open && active}
        onOpenChange={open => setTrace({ runId: run.id, open })} triggerRef={traceTrigger} />}
    </div>
  </div></ExecutionContentContext>
}
