/*
 * [OUTPUT]: 单聊回执独立于正文的悬停区域，侧边操作栏为回执留出空间。
 * [OUTPUT]: 执行过程入口传回当前按钮，供单轮轨迹关闭后还原焦点。
 * [OUTPUT]: 分段公开回复可各自使用消息气泡，整条回复共用持久消息操作和表情。
 * [OUTPUT]: 回复预览复用正文卡布局，发布后开放消息工具条。
 * [OUTPUT]: 正文与文件分别按自身宽度定位操作栏，共用消息身份，回执和表情汇总显示一次。
 * [OUTPUT]: 消息工具栏提供设为员工任务或查看关联任务，原执行过程按钮保持。
 * [OUTPUT]: 任务消息提供关联任务入口，与原执行过程工具并存。
 * [OUTPUT]: 系统复制写入成功后显示Sonner复制成功，失败不弹成功提示。
 * [OUTPUT]: 失败/取消/中断的执行过程及自动化镜像保留在聊天；支持显式继续、原生复制和员工配置右键入口。
 * [OUTPUT]: 消息复制使用仅主窗口可调用的系统剪贴板写入桥，浏览器预览保留Web回退；成功后才显示已复制。
 * [OUTPUT]: 操作/加载/校验错误统一Sonner，页面不插入报错DOM；重试/核对等操作保持独立可用。
 * [OUTPUT]: 渠道投递状态归发送按钮Tooltip，悬停与键盘焦点可查，不常驻正文。
 * [OUTPUT]: 2026-10-15最新16组03 §16替代旧只读镜像/额外讨论：渠道记录直接续聊共用上下文与session，回发按本轮来源；回答工具条明确发送，实际进度02 §7.23。
 * [OUTPUT]: 2026-10-10 消息卡支持外侧接收回执插槽，原工具条/表情/复制和引用语义保持。
 * [INPUT]: 公开消息、当前个人资料、共享表情目录、真实引用/Trace 回调、桌面请求封装与 Sonner 错误反馈。
 * [OUTPUT]: 复制/表情失败使用 Sonner，已知剪贴板权限错误使用简短中文，未知错误保留真实信息，复制标记仅在本次写入成功后显示；本人操作与表情回应统一显示当前配置名称，不重写历史名称；共用 Soft Card 边缘的消息/工具条、实测宽度定位、保持焦点和亮度的持久表情操作及本机常用偏好；表情浮层开关不控制工具条显示。
 * [POS]: 单聊与群聊共用的消息交互；不改变模型上下文、轮次或工作状态。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { defaultUserProfile, messageDisplayName, type LocalUserProfile } from '@boai/shared/domain/profile'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { Message } from '@boai/shared/domain'
import { reactionEmojis, type ReactionEmoji } from '@boai/shared/domain/message-reactions'
import { Check, Copy, Reply, Share, ThumbsUp, Clock, Workflow } from '@/components/icons'
import { useMutation } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { notify as toast } from '@boai/ui/sonner'
import { getDesktopClient } from '@/services/request/desktop-client'

const REACTION_USAGE_KEY = 'boai.message-reaction-usage'
const TOOLBAR_GAP = 8
const RECEIPT_GAP = 4
const LONG_MESSAGE_WIDTH = 480
const LONG_MESSAGE_RATIO = 0.7
function reactionUsage(): Record<string, number> {
  try {
    const value = JSON.parse(localStorage.getItem(REACTION_USAGE_KEY) ?? '{}')
    return Object.fromEntries(reactionEmojis.map(([emoji]) => [emoji, Number.isSafeInteger(value?.[emoji]) && value[emoji] > 0 ? value[emoji] : 0]))
  } catch { return {} }
}
function rememberReaction(emoji: ReactionEmoji) {
  try { const usage = reactionUsage(); usage[emoji] = Math.min((usage[emoji] ?? 0) + 1, 1_000_000); localStorage.setItem(REACTION_USAGE_KEY, JSON.stringify(usage)) } catch { /* Optional local presentation preference. */ }
}

type MessageCardProps = {
  message: Message
  profile?: Pick<LocalUserProfile, 'displayName'>
  children?: ReactNode
  attachments?: ReactNode
  receipt?: ReactNode
  separateBubbles?: boolean
  provisional?: boolean
  onReply(): void
  onTrace(trigger: HTMLButtonElement): void
  onTask?(): void
  onCreateTask?(): void
  onPublish?(): void
  publishDisabled?: boolean
  publishDescription?: string
}

export function MessageCard({ separateAttachments, children, attachments, receipt, ...actions }: MessageCardProps & { separateAttachments?: boolean }) {
  if (!separateAttachments || !attachments) return <MessageCardPart {...actions} attachments={attachments} receipt={receipt}>{children}</MessageCardPart>
  return <div className="message-parts">
    <MessageCardPart {...actions} showReactions={false}>{children}</MessageCardPart>
    <MessageCardPart {...actions} attachments={attachments} receipt={receipt} />
  </div>
}

function MessageCardPart({ message, separateBubbles, provisional, profile = defaultUserProfile, children, attachments, receipt, showReactions = true, onReply, onTrace, onTask, onCreateTask, onPublish, publishDisabled, publishDescription }: MessageCardProps & { showReactions?: boolean }) {
  const sender = messageDisplayName(message, profile)
  const space = useRef<HTMLDivElement>(null), content = useRef<HTMLDivElement>(null), toolbar = useRef<HTMLDivElement>(null)
  const reactionTrigger = useRef<HTMLButtonElement>(null)
  const [placement, setPlacement] = useState<'beside' | 'corner'>('corner')
  const [open, setOpen] = useState(false), [usage, setUsage] = useState<Record<string, number>>({}), [copied, setCopied] = useState(false)
  const { busy, run } = useMutation()
  const hasReceipt = Boolean(receipt)
  useLayoutEffect(() => {
    const receiptIcon = space.current?.querySelector<HTMLElement>(':scope > .message-receipt')
    const measure = () => {
      const available = space.current?.clientWidth ?? 0, width = content.current?.offsetWidth ?? 0, tools = toolbar.current?.offsetWidth ?? 0
      if (toolbar.current && content.current) {
        const top = receiptIcon ? Math.min(0, receiptIcon.offsetTop - content.current.offsetTop - RECEIPT_GAP - toolbar.current.offsetHeight) : 0
        toolbar.current.style.setProperty('--message-toolbar-side-top', `${top}px`)
      }
      if (available) setPlacement(width > Math.min(LONG_MESSAGE_WIDTH, available * LONG_MESSAGE_RATIO) || width + tools + TOOLBAR_GAP > available ? 'corner' : 'beside')
    }
    const observer = new ResizeObserver(measure)
    for (const element of [space.current, content.current, toolbar.current, receiptIcon]) if (element) observer.observe(element)
    measure()
    return () => observer.disconnect()
  }, [hasReceipt, provisional])
  const reactions = message.reactions ?? []
  const groups = reactionEmojis.flatMap(([emoji, label]) => {
    const people = reactions.filter(item => item.emoji === emoji)
    return people.length ? [{ emoji, label, names: people.map(person => person.senderId === 'user' ? profile.displayName : person.senderName).join('、'), selected: people.some(person => person.senderId === 'user') }] : []
  })
  const frequent = [...reactionEmojis].filter(([emoji]) => usage[emoji] > 0).sort((a, b) => usage[b[0]] - usage[a[0]]).slice(0, 9)
  const react = (emoji: ReactionEmoji) => void run(async () => {
    const active = !reactions.some(item => item.emoji === emoji && item.senderId === 'user')
    const focused = document.activeElement
    await getDesktopClient()!.request('setMessageReaction', { conversationId: message.conversationId, messageId: message.id, emoji, active })
    if (active) rememberReaction(emoji)
    // A removed pill must not drop keyboard focus onto the page or scroll the chat.
    if (!active && !open && focused === document.activeElement && focused?.classList.contains('message-reaction')) reactionTrigger.current?.focus({ preventScroll: true })
    setOpen(false)
  })
  const copy = () => void run(async () => {
    setCopied(false)
    const desktop = getDesktopClient()
    if (!desktop?.writeClipboardText && typeof navigator.clipboard?.writeText !== 'function') throw new Error('复制失败：当前无法使用剪贴板。')
    try {
      if (desktop?.writeClipboardText) await desktop.writeClipboardText(message.content)
      else await navigator.clipboard.writeText(message.content)
    }
    catch (failure) {
      if ((failure instanceof DOMException || failure instanceof Error) && failure.name === 'NotAllowedError') throw new Error('复制失败：未获得剪贴板权限。')
      throw failure
    }
    setCopied(true)
    toast.success('复制成功')
  })
  const pick = ([emoji, label]: typeof reactionEmojis[number]) => <Button key={emoji} variant="ghost" size="icon" className="reaction-choice" aria-label={`回应：${label}`} title={label} aria-pressed={reactions.some(item => item.emoji === emoji && item.senderId === 'user')} disabled={busy} focusableWhenDisabled onClick={() => react(emoji)}><span className="reaction-emoji" aria-hidden="true">{emoji}</span></Button>
  const reactionsBar = showReactions && !!groups.length && <div className="message-reactions" aria-label="消息表情回应" aria-busy={busy}>{groups.map(({ emoji, label, names, selected }) => <Button variant="ghost" size="content" className="message-reaction" key={emoji} aria-label={`${selected ? '取消' : '添加'}${label}回应，${names}`} aria-pressed={selected} disabled={busy} focusableWhenDisabled onClick={() => react(emoji)}><span className="reaction-emoji" aria-hidden="true">{emoji}</span><span className="reaction-people">{names}</span></Button>)}</div>
  return <div className="message-content-space" ref={space}>
    <div className="message-content" ref={content} data-toolbar-placement={placement} data-with-files={attachments ? true : undefined}>
      {children && <div className={separateBubbles ? "flex min-w-0 flex-col gap-2" : "message-card soft-card"}>
        {children}
        {!attachments && reactionsBar}
      </div>}
      {attachments}
      {attachments && reactionsBar}
      {!provisional && <div className="message-tools soft-card" ref={toolbar} role="toolbar" aria-label={`${sender} 的消息操作`}>
        <Popover open={open} onOpenChange={value => { setOpen(value); if (value) setUsage(reactionUsage()) }}>
          <PopoverTrigger render={<Button ref={reactionTrigger} variant="ghost" size="icon-sm" className="reaction-action" aria-label={`回应 ${sender} 的消息`} title="表情回应" disabled={message.status === 'streaming'} />}><ThumbsUp /></PopoverTrigger>
          <PopoverContent side="top" align={message.senderType === 'user' ? 'end' : 'start'} className="message-emoji-picker" aria-busy={busy} style={{ width: 360, maxWidth: 'calc(100vw - 24px)', padding: 0, gap: 0 }}>
            <PopoverTitle>默认表情</PopoverTitle>
            <div className="reaction-grid">{reactionEmojis.map(pick)}</div>
            {!!frequent.length && <section className="reaction-frequent"><h4>最常使用</h4><div className="reaction-grid">{frequent.map(pick)}</div></section>}
          </PopoverContent>
        </Popover>
        <Button variant="ghost" size="icon-sm" className="reply-action" aria-label={`引用 ${sender} 的消息`} title="引用回复" onClick={onReply}><Reply /></Button>
        <Button variant="ghost" size="icon-sm" aria-label={`复制 ${sender} 的消息`} title={copied ? '已复制' : '复制消息'} onClick={copy}>{copied ? <Check /> : <Copy />}</Button>
        {onPublish && <Tooltip><TooltipTrigger render={<Button variant="ghost" size="icon-sm" aria-label="发送到渠道" disabled={publishDisabled} focusableWhenDisabled onClick={onPublish} />}><Share /></TooltipTrigger><TooltipContent className="whitespace-pre-wrap">{publishDescription ?? '发送到渠道'}</TooltipContent></Tooltip>}
        {onCreateTask && <Button variant="ghost" size="icon-sm" aria-label="设为员工任务" title="设为员工任务" onClick={onCreateTask}><Clock /></Button>}
        {onTask && <Button variant="ghost" size="icon-sm" aria-label="查看关联任务" title="查看关联任务" onClick={onTask}><Clock /></Button>}
        {message.senderType === 'agent' && <Button variant="ghost" size="icon-sm" className="trace-action" aria-label={`查看 ${sender} 的执行过程`} title="查看执行过程" onClick={event => onTrace(event.currentTarget)}><Workflow /></Button>}
      </div>}
    </div>
    {receipt}
  </div>
}
