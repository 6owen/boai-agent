/*
 * [INPUT]: 数字员工公开消息、执行步骤及员工执行前结束的轮次。
 * [OUTPUT]: 聊天和任务共用回复气泡及消息元信息行。内部决定不读取步骤，未发布的任务进展只在详情查看。
 * [POS]: 员工消息正文、底部状态和单轮轨迹的共用入口。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { AgentRun, DiscussionTurn } from '@boai/shared/domain'
import type { ExecutionEvidence } from '@boai/shared/domain/execution'
import type { DesktopApi } from '@boai/shared/ipc'
import { Markdown } from '@/components/common/markdown'
import { Button } from '@/components/ui/button'
import { ExecutionNarration } from './ExecutionNarration'
import { RecordedProgress } from './execution-feed'
import { ExecutionContentContext } from './ExecutionVirtualList'
import type { ExecutionContentCache } from './execution-content-cache'
import { MessageStepsMeta } from './message-steps-meta'
import { messageTimeline } from './message-timeline'
import { MessageTraceDialog } from './message-trace-dialog'
import { useMessageReplyEvidence } from './use-message-reply-evidence'

function Bubble({ children, published }: { children: ReactNode; published?: boolean }) {
  return <div data-published-reply={published || undefined} className="message-card soft-card w-fit max-w-full self-start"><div className="message-bubble markdown">{children}</div></div>
}

const emptyReplyLabels: Partial<Record<AgentRun['status'], string>> = {
  failed: '本次回复失败。', cancelled: '本次回复已停止。', interrupted: '本次回复已中断。',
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

// A turn can end before an employee starts. Never request evidence for a private decision.
export function UnstartedReply({ api, run, timestamp }: { api: DesktopApi; run: AgentRun | DiscussionTurn; timestamp: ReactNode }) {
  const status = 'agentId' in run ? run.status : 'interrupted'
  return <>
    <div className="message-content"><Bubble>{emptyReplyLabels[status]}</Bubble></div>
    <MessageStepsMeta api={api} run={run} state={activityLabel(status)} timestamp={timestamp}
      errorDetails={<p className="m-0 text-xs text-muted-foreground">本轮没有执行步骤记录。</p>} />
  </>
}

export function EmployeeReplyFeed({ api, run, active, thinking = false, cache, stop, finalReply, publishedReplyText, publishedTexts, timestamp, renderMessage }: {
  api: DesktopApi; run: AgentRun; active: boolean; thinking?: boolean; cache: ExecutionContentCache
  timestamp?: ReactNode; renderMessage?(bubbles: ReactNode, openTrace?: (trigger: HTMLButtonElement) => void): ReactNode
  stop?: ReactNode; finalReply?: ReactNode; publishedReplyText?: string; publishedTexts?: string[]
}) {
  const { root, events, error, retry } = useMessageReplyEvidence(api, run, active)
  const [trace, setTrace] = useState<{ runId: string; open: boolean }>()
  useEffect(() => {
    if (!active) setTrace(undefined)
  }, [active])
  const traceTrigger = useRef<HTMLButtonElement>(null)
  // Some providers expose intermediate drafts only to the execution inspector.
  // Their chat body comes from the published message or its public reply preview.
  const task = run.responseKind === 'task' || Boolean(run.origin)
  const hasPublicBlocks = !task && (run.backend?.kind === 'claude-local' || run.backend?.kind === 'codex-local')
  const { texts, steps } = useMemo(() => messageTimeline(events, run.finishedAt), [events, run.finishedAt])
  const live = ['queued', 'running', 'waiting_approval'].includes(run.status)
  const preview = (event?: ExecutionEvidence) => String((event?.payload as { text?: string } | null)?.text ?? '')
  const showText = (text: string) => Boolean(text.trim()) && !publishedTexts?.includes(text.trim())
  const state = live && run.cancellation ? '正在停止…' : activityLabel(run.status)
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
  // An explicit send_message can publish its block before the employee continues speaking.
  const matchesPublished = (event: ExecutionEvidence) => published && (preview(event).trim() === published
    || (longMatch?.id === event.id && longMatch.revision === event.revision && longMatch.text === published))
  // The message snapshot and evidence subscription can deliver the same final block in either order.
  const exactMatch = published ? [...texts].reverse().find(matchesPublished) : undefined
  const tail = preview(latest).trim()
  const lastIsGrowingReply = latest && published && tail && published.startsWith(tail)
    && latest.sequence >= (steps.at(-1)?.sequence ?? 0)
  const publishedBlock = exactMatch || (lastIsGrowingReply ? latest : undefined)
  const replying = (latest?.sequence ?? -1) >= (steps.at(-1)?.sequence ?? 0) || Boolean(publishedReplyText && !steps.length)
  const hasReply = finalReply || hasPublicBlocks && texts.some(event => event.deferred || showText(preview(event))) || publishedTexts?.length
  const emptyReply = !hasReply && emptyReplyLabels[run.status]
  const bubbles = <div className="flex min-w-0 max-w-full flex-col items-start gap-2">
    {hasPublicBlocks && texts.map(event =>
      <ExecutionNarration key={event.id} api={api} run={run} evidence={event}
        preview={preview(event)} onBodyReady={matchBody} renderText={text => {
          if (event === publishedBlock) return <Bubble published>{finalReply}</Bubble>
          return showText(text) ? <Bubble><Markdown>{text}</Markdown></Bubble> : null
        }} />
    )}
    {emptyReply && <Bubble>{emptyReply}</Bubble>}
    {finalReply && (!hasPublicBlocks || !publishedBlock) && <Bubble published>{finalReply}</Bubble>}
  </div>
  const content = renderMessage ? renderMessage(bubbles, !live && steps.length > 0 ? openTrace : undefined) : <div className="message-content">{bubbles}</div>
  return <ExecutionContentContext value={cache}><div ref={root} className="min-w-0">
    {content}
    {error && <Button variant="link" size="sm" title={error} onClick={retry}>步骤读取失败，重试</Button>}
    <MessageStepsMeta api={api} run={run} steps={steps} live={live} active={active} thinking={thinking}
      errorDetails={task && !live && <>
        {texts.map(event => <ExecutionNarration key={event.id} api={api} run={run} evidence={event} preview={preview(event)}
          renderText={text => text.trim() !== published && showText(text) ? <Markdown>{text}</Markdown> : null} />)}
        {!steps.length && <RecordedProgress run={run} />}
      </>}
      replying={replying}
      state={state} timestamp={timestamp} stop={stop} openTrace={openTrace} />
    {!live && trace?.runId === run.id && <MessageTraceDialog api={api} run={run} steps={steps} open={trace.open && active}
      onOpenChange={open => setTrace({ runId: run.id, open })} triggerRef={traceTrigger} />}
  </div></ExecutionContentContext>
}
