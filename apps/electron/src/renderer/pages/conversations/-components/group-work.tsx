/*
 * [OUTPUT]: 按群保留未确认的开工请求，先核对回执再允许重新提交。
 * [INPUT]: 当前本地群、成员、草稿和各自的工作会话。
 * [OUTPUT]: 从群聊选择执行员工，按原消息打开工作会话或回到群聊。
 * [POS]: 工作入口和导航。执行、补充、审批和停止复用原聊天。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { useRef, useState } from 'react'
import type { Conversation, Message, Snapshot } from '@boai/shared/domain'
import type { DesktopApi, Methods } from '@boai/shared/ipc'
import { isCoreAgent } from '@boai/shared/domain/core-agent'
import { notify as toast } from '@boai/ui/sonner'
import { errorText } from '@/components/common'
import { ArrowLeft, ChevronRight, List, Plus } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { Textarea } from '@/components/ui/textarea'
import { draftContent, draftResourceReferences } from '../inline-mentions'
import type { ChatDraft } from '../presentation'

type Navigate = (id: string, messageId?: string) => void
type WorkInput = Methods['startGroupWork']['input']

function workState(room: Conversation) {
  if (room.groupWork?.archived) return '已归档'
  switch (room.activity) {
    case 'running': return '执行中'
    case 'waiting_approval': return '待批准'
    case 'queued': return '排队中'
    case 'failed': return '执行失败'
    default: return ''
  }
}

export function GroupWorkActions({ room, snapshot, api, draft, onOpen, onConsumed, busy }: {
  room: Conversation; snapshot: Snapshot; api: DesktopApi; draft: ChatDraft; onOpen: Navigate; onConsumed(draft: ChatDraft): void; busy: boolean
}) {
  const [list, setList] = useState(false)
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
  const [text, setText] = useState('')
  const receiptKey = 'boai.pending-group-work.' + room.id
  const [retry, setRetry] = useState<WorkInput | undefined>(() => {
    try {
      const input = JSON.parse(localStorage.getItem(receiptKey) ?? 'null')
      if (input?.conversationId === room.id && typeof input.requestId === 'string' && typeof input.content === 'string'
        && Array.isArray(input.employeeIds) && input.employeeIds.every((id: unknown) => typeof id === 'string')) return input
    } catch { /* A corrupt record cannot be sent. */ }
  })
  const previous = useRef<WorkInput | undefined>(retry)
  const submitted = useRef(false)
  const source = useRef<ChatDraft | undefined>(undefined)
  const parentId = room.groupWork?.groupId ?? room.id
  const sessions = snapshot.conversations.filter(item => item.groupWork?.groupId === parentId)
    .sort((a, b) => (b.lastMessageAt ?? b.createdAt).localeCompare(a.lastMessageAt ?? a.createdAt))
  const members = snapshot.agents.filter(agent => room.agentIds.includes(agent.id) && agent.active && !isCoreAgent(agent) && agent.executionBackend?.kind !== 'acp-local')
  const available = selected.length && selected.every(id => members.some(agent => agent.id === id))
  const begin = () => {
    const plain = !draft.replyId && !draft.browserReference && !draft.channelReference && !draft.questionReply && !draft.artifactRevision && !draft.materialEdit && !draft.materials?.length && !draft.submission && !draftResourceReferences(draft).length
    source.current = plain ? draft : undefined
    setSelected(retry?.employeeIds ?? (plain ? draft.mentionIds.filter(id => members.some(agent => agent.id === id)) : []))
    setText(retry?.content ?? (plain ? draftContent(draft) : ''))
    setOpen(true)
  }
  const submit = async () => {
    if (submitted.current || (!retry && (!available || !text.trim()))) return
    const prior = previous.current
    const input = prior && prior.content === text.trim() && JSON.stringify(prior.employeeIds) === JSON.stringify(selected)
      ? prior : { conversationId: room.id, content: text.trim(), employeeIds: selected, requestId: crypto.randomUUID() }
    previous.current = input
    const { requestId, content } = input
    const check = async () => {
      const receipt = await api.request('getMessageReceipt', { requestId })
      if (!receipt) return false
      if (receipt.conversationId !== room.id || !receipt.groupWorkSessionIds?.length || receipt.content !== content ||
        JSON.stringify(receipt.mentionIds) !== JSON.stringify(input.employeeIds)) throw new Error('开工回执与原请求不一致')
      return true
    }
    const clear = () => {
      if (localStorage.getItem(receiptKey) === JSON.stringify(input)) localStorage.removeItem(receiptKey)
      setRetry(undefined)
    }
    submitted.current = true
    setPending(true)
    try {
      if (retry) {
        // Reconciliation never sends a second instruction, even after a reload.
        if (!await check()) {
          clear()
          toast.info('未查到开工记录，可重新提交')
          return
        }
      } else {
        localStorage.setItem(receiptKey, JSON.stringify(input))
        try { await api.request('startGroupWork', input) }
        catch (error) {
          setRetry(input)
          if (!await check()) { clear(); throw error }
        }
      }
      clear()
      previous.current = undefined
      if (source.current && draftContent(source.current) === content && (!retry || JSON.stringify(source.current.mentionIds) === JSON.stringify(input.employeeIds))) onConsumed(source.current)
      setOpen(false)
    } catch (error) { toast.error(errorText(error)) }
    finally { submitted.current = false; setPending(false) }
  }
  return <>
    {room.groupWork ? <Button variant="ghost" size="sm" onClick={() => onOpen(parentId, room.groupWork?.messageId)}><ArrowLeft />返回群聊</Button>
      : <Button variant="ghost" size="sm" onClick={begin} disabled={busy || (!members.length && !retry)}><Plus />{retry ? '核对开工' : '开始工作'}</Button>}
    {!!sessions.length && <Popover open={list} onOpenChange={setList}>
      <PopoverTrigger render={<Button variant="ghost" size="icon-sm" aria-label="工作会话" title="工作会话" />}><List /></PopoverTrigger>
      <PopoverContent align="end" className="w-[min(24rem,calc(100vw-1.5rem))] max-h-[min(24rem,var(--available-height))] overflow-y-auto">
        <PopoverTitle>工作会话</PopoverTitle>
        {sessions.map(item => <Button key={item.id} variant="ghost" size="content" className="w-full min-w-0 gap-2 px-2 py-1.5 aria-[current=page]:bg-muted"
          aria-current={item.id === room.id ? 'page' : undefined} title={item.title}
          onClick={() => { setList(false); if (item.id !== room.id) onOpen(item.id) }}>
          <span className="min-w-0 flex-1 truncate text-left">{item.title}</span>
          <span className="text-xs text-muted-foreground">{workState(item)}</span>
        </Button>)}
      </PopoverContent>
    </Popover>}
    <Dialog open={open} onOpenChange={value => { if (!pending) setOpen(value) }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>开始工作</DialogTitle>
          <DialogDescription>同一份要求发给所选员工。公开回复和文件入口会发到群里。</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          {members.map(agent => <label key={agent.id} className="flex min-w-0 cursor-pointer items-center gap-2 rounded-md border border-input px-3 py-2 text-sm">
            <Checkbox checked={selected.includes(agent.id)} disabled={pending || !!retry} onCheckedChange={checked =>
              setSelected(ids => checked ? [...ids, agent.id] : ids.filter(id => id !== agent.id))} />
            <span className="truncate">{agent.name}</span>
          </label>)}
        </div>
        <Textarea aria-label="工作内容" placeholder="需要他们做什么？" className="min-h-28" maxLength={100000} value={text} disabled={pending || !!retry} onChange={event => setText(event.target.value)} />
        <DialogFooter>
          {retry && <Button variant="ghost" disabled={pending} onClick={() => {
            localStorage.removeItem(receiptKey)
            setRetry(undefined)
          }}>编辑原指令</Button>}
          <Button variant="secondary" disabled={pending} onClick={() => setOpen(false)}>取消</Button>
          <Button disabled={pending || (!retry && (!available || !text.trim()))} onClick={() => void submit()}>{retry ? '核对回执' : '开始工作'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>
}

export function GroupWorkLinks({ message, snapshot, onOpen }: { message: Message; snapshot: Snapshot; onOpen: Navigate }) {
  return <div className="flex max-w-full flex-wrap gap-1">
    {message.groupWorkSessionIds?.map(id => {
      const room = snapshot.conversations.find(item => item.id === id && item.groupWork?.groupId === message.conversationId)
      if (!room) return null
      const name = snapshot.agents.find(agent => agent.id === room.agentIds[0])?.name
      const state = workState(room)
      const files = message.groupWorkResult?.fileNames
      return <Button key={id} variant="secondary" size="sm" className="min-w-0 max-w-full" onClick={() => onOpen(id, message.groupWorkResult?.messageId)}>
        <span className="truncate">{name} · {files?.length ? files.join('、') : '工作会话'}{state && ' · ' + state}</span><ChevronRight />
      </Button>
    })}
  </div>
}
