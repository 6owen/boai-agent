/*
 * [OUTPUT]: 步骤入口和时间位于消息底部元信息中，展开详情随文排版。
 * [INPUT]: Claude 的公开文本块、工具活动与已发布的聊天消息。
 * [OUTPUT]: 逐块显示消息，默认收起工具，并在同一入口呈现当前动作或完成时的步数与时长。
 * [POS]: 普通 Claude 私聊的正文与执行过程。
 */
import { useCallback, useId, useMemo, useState, type ReactNode } from 'react'
import type { AgentRun } from '@boai/shared/domain'
import type { ExecutionEvidence } from '@boai/shared/domain/execution'
import type { DesktopApi } from '@boai/shared/ipc'
import { buildLiveExecutionProgress, type ExecutionStep } from '@boai/shared/rovai'
import { Markdown } from '@/components/common/markdown'
import { ChevronRight, LoaderCircle } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { ExecutionNarration } from './ExecutionNarration'
import { ExecutionContentContext } from './ExecutionVirtualList'
import type { ExecutionContentCache } from './execution-content-cache'
import { ToolRow } from './execution-feed'
import { useClaudeReplyEvidence } from './use-claude-reply-evidence'

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' ? value as Record<string, unknown> : {}
}

function toolLabel(event: ExecutionEvidence) {
  const item = record(record(event.payload).item)
  const input = record(item.input)
  const name = event.canonical?.toolName || String(item.name ?? '')
  const filename = typeof input.file_path === 'string' ? input.file_path.split(/[\\/]/).at(-1) : undefined
  switch (name.toLowerCase()) {
    case 'read': return filename ? `读取 ${filename}` : '读取文件'
    case 'write': case 'edit': case 'multiedit': return filename ? `编辑 ${filename}` : '编辑文件'
    case 'skill': return typeof input.skill === 'string' && input.skill ? `使用技能 ${input.skill}` : '使用技能'
    case 'toolsearch': return '查找工具'
    case 'grep': case 'glob': return '查找文件'
    case 'bash': return '运行命令'
    case 'webfetch': return '读取网页'
    case 'websearch': return '搜索网页'
    case 'mcp__boai__browser_tool':
      switch (input.action) {
        case 'navigate': case 'open': return '打开网页'
        case 'snapshot': return '读取网页'
        case 'screenshot': return '截取网页画面'
        case 'search': return '搜索网页'
        case 'click': return '点击网页元素'
        default: return '使用浏览器'
      }
    default: return name ? `使用 ${name}` : '执行工具'
  }
}

function stepFor(event: ExecutionEvidence, runId: string): ExecutionStep {
  if (!event.deferred) {
    const original = buildLiveExecutionProgress([event], runId, { textMode: 'complete', includePublicResults: true }).items.find(item => item.kind === 'tool')
    if (original) return original.step
  }
  const canonical = event.canonical
  const outcome = canonical?.outcome
  const outcomes = { succeeded: 'completed', failed: 'failed', cancelled: 'stopped', denied: 'skipped', not_executed: 'skipped' } as const
  const state = outcome && outcome in outcomes ? outcomes[outcome as keyof typeof outcomes]
    : event.eventType === 'activity.started' ? 'running' : 'recorded'
  const domain = canonical?.activityDomain ?? 'tool'
  return {
    id: canonical?.operationId ?? event.id, title: toolLabel(event), status: state, activityDomain: domain,
    iconKind: domain === 'shell' ? 'terminal' : domain === 'file' ? 'file' : domain === 'web' ? 'web' : 'tool',
    toolName: canonical?.toolName ?? null, credibility: canonical?.credibility ?? 'unknown',
    publicCommand: null, publicResult: null, detail: '',
  }
}

function Bubble({ children, published }: { children: ReactNode; published?: boolean }) {
  return <div data-published-reply={published || undefined} className="message-card soft-card w-fit max-w-full self-start"><div className="message-bubble markdown">{children}</div></div>
}

function elapsed(run: AgentRun) {
  if (!run.finishedAt) return ''
  const duration = Date.parse(run.finishedAt) - Date.parse(run.createdAt)
  return Number.isFinite(duration) && duration >= 0 ? ` · ${Math.round(duration / 1000)} 秒` : ''
}

export function ClaudeReplyFeed({ api, run, active, cache, stop, finalReply, publishedReplyText, publishedTexts, timestamp, renderMessage }: {
  api: DesktopApi; run: AgentRun; active: boolean; cache: ExecutionContentCache
  timestamp?: ReactNode; renderMessage?(bubbles: ReactNode): ReactNode
  stop?: ReactNode; finalReply?: ReactNode; publishedReplyText?: string; publishedTexts?: string[]
}) {
  const { root, events, error, retry } = useClaudeReplyEvidence(api, run, active)
  const [expanded, setExpanded] = useState(false)
  const listId = useId()
  const { texts, tools } = useMemo(() => {
    const texts: ExecutionEvidence[] = [], operations = new Map<string, ExecutionEvidence>()
    for (const event of events) {
      if (event.eventType === 'agent.text.block') texts.push(event)
      else if (event.eventType.startsWith('activity.')) {
        const type = record(record(event.payload).item).type
        if (!['reasoning', 'agentMessage', 'userMessage', 'plan'].includes(String(type))) operations.set(event.canonical?.operationId ?? event.id, event)
      }
    }
    return { texts, tools: [...operations.values()] }
  }, [events])
  const live = ['queued', 'running', 'waiting_approval'].includes(run.status)
  const current = [...tools].reverse().find(event => event.canonical ? event.canonical.phase !== 'terminal' : event.eventType === 'activity.started')
  const state = run.status === 'waiting_approval' ? '等待批准' : run.status === 'queued' ? '等待执行资源'
    : run.status === 'failed' ? '处理失败' : ['cancelled', 'interrupted'].includes(run.status) ? '已停止'
    : live ? (current ? `正在${toolLabel(current)}` : '正在处理') : undefined
  const summary = [state, tools.length ? `${tools.length} 个步骤${live ? '' : elapsed(run)}` : undefined].filter(Boolean).join(' · ')
  const hasStatus = tools.length > 0 || Boolean(state)
  const canExpand = tools.length > 0 || live
  const latest = texts.at(-1)
  const preview = (event?: ExecutionEvidence) => String(record(event?.payload).text ?? '')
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
    {renderMessage ? renderMessage(bubbles) : <div className="message-content">{bubbles}</div>}
    {error && <Button variant="link" size="sm" title={error} onClick={retry}>步骤读取失败，重试</Button>}
    {run.error && <details className="text-xs text-muted-foreground"><summary>错误详情</summary><pre className="whitespace-pre-wrap break-words">{run.error}</pre></details>}
    <div className="message-steps">
      {(timestamp || hasStatus) && <div className="message-meta message-meta-bottom" data-slot={hasStatus ? 'claude-steps-status' : undefined}>
        {canExpand ? <button type="button" aria-expanded={expanded} aria-describedby={listId + "-summary"} aria-controls={expanded ? listId : undefined} aria-label={expanded ? '收起执行步骤' : '查看执行步骤'}
          data-slot="claude-steps-toggle" onClick={() => setExpanded(value => !value)}
          className="inline-flex min-w-0 items-center gap-1 text-left hover:text-foreground focus-visible:outline-ring">
          {live && run.status !== 'waiting_approval' && <LoaderCircle aria-hidden="true" className="size-3 shrink-0 motion-safe:animate-spin" />}
          <span id={listId + "-summary"} className="truncate">{summary}</span><ChevronRight aria-hidden="true" className={expanded ? 'size-3 shrink-0 rotate-90' : 'size-3 shrink-0'} />
        </button> : state && <span>{state}</span>}
        {stop}
        {timestamp}
      </div>}
      {expanded && canExpand && <div id={listId} data-slot="claude-steps-list" role="region" aria-label="执行步骤" className="message-content flex flex-col gap-2 border-l border-border pl-3">
        {tools.length === 0 && <span className="text-xs leading-relaxed text-muted-foreground">本次执行创建于 <time dateTime={run.createdAt}>{new Date(run.createdAt).toLocaleTimeString('zh-CN', { hour12: false })}</time></span>}
        {tools.map(event => <ToolRow key={event.id} api={api} run={run} step={stepFor(event, run.id)} evidence={[event]} />)}
      </div>}
    </div>
  </div></ExecutionContentContext>
}
