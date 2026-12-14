/*
 * [OUTPUT]: 发送回执与回复活动行共用员工接收判断，单独保留 Claude 提交状态。
 * [OUTPUT]: 回执提示显示在图标下方，执行过程由当前消息共用的步骤组件显示。
 * [OUTPUT]: 聊天步骤沿当前轮思考状态显示动作，并在完成时打开本轮执行轨迹。
 * [OUTPUT]: 普通数字员工聊天共用底部时间、活动状态与轨迹入口，头像由消息行渲染。
 * [OUTPUT]: Claude 的公开回复与执行步骤共用一处实时状态、展开和停止入口。
 * [OUTPUT]: Claude 会话提交回执可在员工首次输出前显示。
 * [OUTPUT]: Claude 回复气泡直接消费同一次执行的公开步骤，等待和批准沿原 Run 状态及停止入口。
 * [OUTPUT]: 在原执行操作区使用共享 ElapsedTime，保留停止后的结束时间。
 * [OUTPUT]: 收起处理过程保留两行思考预览，完整工具明细按需展开，最终回复替换沿原消息逻辑。
 * [OUTPUT]: 聊天处理卡默认单行：原logo及当前动作在左，计时/停止/展开在右；Motion过渡完整正文高度，收起后无正文残片。
 * [OUTPUT]: 顶部图标统一ghost样式；聊天内部思考/工具组默认收起，停止仅更新状态与计时，保留用户展开选择和展开入口。
 * [OUTPUT]: 补充指令回执区分宿主接受、原生当前轮次确认和未知，不以普通调度冒充生效。
 * [OUTPUT]: 2026-10-27按用户要求删除执行卡查看/继续与任务结果；卡片只展示原执行内容和状态。
 * [OUTPUT]: 终态卡片整行展开原始原因和公开步骤。中断与手动停止分开，未开始执行时不读取内部判断。
 * [OUTPUT]: 执行与失败卡片共用可用宽度；错误在完整过程内呈现，完成替换答案保持。
 * [OUTPUT]: 失败/取消/中断的执行过程及自动化镜像保留在聊天；支持原生复制和员工配置入口。
 * [OUTPUT]: 运行时插件复用原生执行进度/停止入口，不展示BOAI本机预算。
 * [OUTPUT]: 执行Soft消息卡随内容撑宽并受聊天区域约束；loading行固定对齐，真实过程向下追加。
 * [OUTPUT]: 执行中员工消息卡直接呈现共享执行流；不向聊天上下文或渠道写入过程消息。
 * [OUTPUT]: 2026-10-11 第13组原生员工与Rovai执行过程接线，沿用BOAI视觉组件；消息流程卡片退役，输入框工具栏保持。
 * [INPUT]: 当前原消息的真实Run/Work、宿主持久阶段、Codex公开摘要及原Trace导航。
 * [OUTPUT]: 已接收回执、聊天内执行卡与共用有界过程清单；不伪造消息、已读或模型思维链。
 * [POS]: 会话和员工执行详情共用的进度投影，审批/交付仍归原业务记录。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新Header，并上浮检查所属目录.folder.md。
 */
import type { AgentRun, Conversation, DiscussionTurn } from '@boai/shared/domain'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Icon, Clock } from '@/components/icons'
import { ElapsedTime, LoadingState } from '@/components/ui/loading-state'
import { Button } from '@/components/ui/button'
import { useId, useState, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import type { DesktopApi } from '@boai/shared/ipc'
import { failureSummary } from '../presentation'
import { EmployeeReplyFeed } from '@/components/detail-panel/employee-reply-feed'
import { employeeReceivedMessage } from '@/components/detail-panel/message-timeline'
import { ExecutionFeed } from '@/components/detail-panel/execution-feed'
import { ExecutionContentCache } from '@/components/detail-panel/execution-content-cache'
import { ExecutionStopButton } from '@/components/detail-panel/execution-stop-button'

export function MessageReceipt({ runs, steering }: { runs: AgentRun[]; steering?: import('@boai/shared/domain/execution').NativeSteeringReceipt }) {
  const received = steering ? steering.delivery === 'submitted' : runs.some(employeeReceivedMessage)
  const submittedToClaude = !steering && runs.some(run => run.backend?.kind === 'claude-local' && run.backend.sessionInputSubmitted)
  const delivered = received || submittedToClaude
  const label = steering ? steering.delivery === 'submitted' ? '原生当前轮次已接收补充' : steering.delivery === 'unknown' ? '补充接收结果未确认，没有自动重发' : '补充已保存，等待原生接收确认' : received ? '员工已接收这条消息' : submittedToClaude ? '已提交到 Claude 会话' : runs.length && runs.every(run => !['queued', 'running', 'waiting_approval'].includes(run.status)) ? '已发送，接收回执未记录' : '已发送，等待员工处理'
  return <Tooltip disableHoverablePopup><TooltipTrigger render={<span className={`message-receipt${delivered ? ' is-received' : ''}`} tabIndex={0} aria-label={label} />}>
    {delivered ? <Icon name="CircleCheck" /> : <Clock />}
  </TooltipTrigger><TooltipContent side="bottom">{label}</TooltipContent></Tooltip>
}

function currentAction(run: AgentRun) {
  if (run.status === 'cancelled') return '已停止'
  if (run.status === 'interrupted') return '已中断'
  if (run.status === 'failed') return '处理失败'
  if (run.status === 'completed') return '已完成'
  if (run.status === 'waiting_approval') return '等待批准'
  if (run.status === 'queued') return '等待执行资源'
  const tool = run.toolEvents.slice().reverse().find(event => event.status === 'running')
  if (tool) return `正在执行 · ${tool.name}`
  const progress = run.progress?.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
  return progress?.text.trim().replace(/\s+/g, ' ') || '正在处理'
}

export function isEmployeeChatReply(run: AgentRun, conversation: Conversation) {
  return run.phase === 'execution' && run.responseKind === 'chat'
    && run.conversationId === conversation.id && !run.origin && !conversation.employeeTaskId && !conversation.channel
    && !['automation', 'channel', 'channel-internal'].includes(conversation.purpose ?? '')
}

/** The provider owns the ordered public blocks. The message owns its final content. */
export function EmployeeReplySteps({ api, run, active, thinking, publishedTexts, publishedReplyText, finalReply, timestamp, renderMessage }: {
  api: DesktopApi
  run: AgentRun
  active: boolean
  thinking?: boolean
  publishedTexts?: string[]
  publishedReplyText?: string
  finalReply?: ReactNode
  timestamp?: ReactNode
  renderMessage?(bubbles: ReactNode, openTrace?: (trigger: HTMLButtonElement) => void): ReactNode
}) {
  const [cache] = useState(() => new ExecutionContentCache())
  return <EmployeeReplyFeed api={api} run={run} active={active} thinking={thinking} cache={cache}
    publishedTexts={publishedTexts} publishedReplyText={publishedReplyText} finalReply={finalReply} timestamp={timestamp} renderMessage={renderMessage}
    stop={<ExecutionStopButton api={api} run={run} active={active} compact />} />
}

/** The only expand control on a finished card opens both its reason and the recorded public steps. */
type ExecutionCardProps = { api: DesktopApi; active: boolean } & (
  | { run: AgentRun; turn?: DiscussionTurn }
  | { run?: undefined; turn: DiscussionTurn }
)

export function ChatExecutionCard({ api, run, turn, active }: ExecutionCardProps) {
  const [cache] = useState(() => new ExecutionContentCache())
  const [expanded, setExpanded] = useState(false)
  const contentId = useId()
  const reducedMotion = useReducedMotion()
  const live = run && ['queued', 'running', 'waiting_approval'].includes(run.status)
  const processRun = run && run.phase !== 'decision' && run.phase !== 'coordination' ? run : undefined
  const interrupted = run ? run.status === 'interrupted' : turn.status === 'interrupted'
  const reason = run?.error?.trim() || turn?.reason?.trim()
  const toggle = {
    'aria-label': expanded ? '收起处理过程' : '展开处理过程',
    'aria-controls': contentId, 'aria-expanded': expanded, onClick: () => setExpanded(value => !value),
  }
  const arrow = <Icon name={expanded ? 'ChevronUp' : 'ChevronDown'} />
  const finishedAt = run?.finishedAt ?? turn?.finishedAt
  const elapsed = (live || finishedAt) && <ElapsedTime data-slot="execution-elapsed" className="mr-1 shrink-0 font-mono text-[length:var(--text-ui-caption)] text-muted-foreground/70 tabular-nums"
    startedAt={run?.createdAt ?? turn?.createdAt} finishedAt={finishedAt} active={active && !!live} />
  return <div className="message-card soft-card min-w-0 w-full max-w-full" data-chat-execution-run={run?.id} data-execution-run-id={run?.id}
    data-interrupted-turn-id={interrupted ? run?.turnId ?? turn?.id : undefined} aria-label={run ? `${run.agentName}的执行过程` : '本轮处理过程'}>
    <div className="flex min-w-0 flex-col">
      <header className="relative z-10 flex min-h-6 min-w-0 items-center justify-between gap-2">
        {live && run ? <>
          <LoadingState label={currentAction(run)} active={active} working={run.status === 'running'} />
          <div className="flex shrink-0 items-center gap-1" data-slot="execution-header-actions">
            {elapsed}
            <ExecutionStopButton key={run.id} api={api} run={run} active={active} compact />
            <Button type="button" variant="ghost" size="icon-xs" title={toggle['aria-label']} {...toggle}>{arrow}</Button>
          </div>
        </> : <button type="button" {...toggle} className="flex min-h-6 w-full min-w-0 cursor-pointer items-center gap-2 rounded-md text-left text-sm">
          <Icon name={run?.status === 'cancelled' ? 'Info' : 'TriangleAlert'} className="shrink-0 text-muted-foreground" />
          <span role="status" className="shrink-0">{run ? currentAction(run) : '已中断'}</span>
          <span className="min-w-0 flex-1 truncate text-muted-foreground">{!expanded && (reason ? failureSummary(reason) : '展开查看详情')}</span>
          <span className="flex shrink-0 items-center gap-1" data-slot="execution-header-actions">{elapsed}{arrow}</span>
        </button>}
      </header>
      <motion.div id={contentId} data-slot="chat-execution-viewport" data-collapsed={!expanded} initial={false} animate={{ height: 'auto' }} transition={{ duration: reducedMotion ? 0 : 0.24, ease: [0.25, 0.1, 0.25, 1] }} className="min-w-0 overflow-hidden text-[length:var(--text-ui-control)] leading-relaxed">
        <div className={live || expanded ? 'pt-2' : undefined}>
          {expanded && !live && <>
            <p data-slot="execution-error" className="m-0 select-text whitespace-pre-wrap wrap-anywhere">{reason || '未记录具体原因。'}</p>
            {interrupted && <p className="m-0 mt-1 text-xs text-muted-foreground">已保留原有回复和成果，未自动重新执行。</p>}
          </>}
          {processRun
            ? (live || expanded) && <ExecutionFeed api={api} run={processRun} active={active} cache={cache} presentation="chat" defaultExpanded={false} compact={!expanded} />
            : expanded && <p className="m-0 mt-2 text-xs text-muted-foreground">本轮没有执行步骤记录。</p>}
        </div>
      </motion.div>
    </div>
  </div>
}
