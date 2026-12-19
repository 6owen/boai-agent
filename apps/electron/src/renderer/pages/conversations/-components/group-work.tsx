/*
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
  const retry = useRef<WorkInput | undefined>(undefined)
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
    setSelected(plain ? draft.mentionIds.filter(id => members.some(agent => agent.id === id)) : [])
    setText(plain ? draftContent(draft) : '')
    setOpen(true)
  }
  const submit = async () => {
    if (submitted.current || !available || !text.trim()) return
    const content = text.trim()
    const previous = retry.current
    const input = previous && previous.content === content && JSON.stringify(previous.employeeIds) === JSON.stringify(selected)
      ? previous : { conversationId: room.id, content, employeeIds: selected, requestId: crypto.randomUUID() }
    retry.current = input
    submitted.current = true
    setPending(true)
    try {
      try { await api.request('startGroupWork', input) }
      catch (error) {
        // A lost acknowledgement must not create another set of work sessions.
        const receipt = await api.request('getMessageReceipt', { requestId: input.requestId }).catch(() => undefined)
        if (receipt?.conversationId !== room.id || !receipt.groupWorkSessionIds?.length || receipt.content !== content ||
          JSON.stringify(receipt.mentionIds) !== JSON.stringify(selected)) throw error
      }
      retry.current = undefined
      if (source.current && draftContent(source.current) === content) onConsumed(source.current)
      setOpen(false)
    } catch (error) { toast.error(errorText(error)) }
    finally { submitted.current = false; setPending(false) }
  }
  return <>
    {room.groupWork ? <Button variant="ghost" size="sm" onClick={() => onOpen(parentId, room.groupWork?.messageId)}><ArrowLeft />返回群聊</Button>
      : <Button variant="ghost" size="sm" onClick={begin} disabled={busy || !members.length}><Plus />开始工作</Button>}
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
          <DialogDescription>每人独立执行，回复和文件入口会发到群里。</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          {members.map(agent => <label key={agent.id} className="flex min-w-0 cursor-pointer items-center gap-2 rounded-md border border-input px-3 py-2 text-sm">
            <Checkbox checked={selected.includes(agent.id)} disabled={pending} onCheckedChange={checked =>
              setSelected(ids => checked ? [...ids, agent.id] : ids.filter(id => id !== agent.id))} />
            <span className="truncate">{agent.name}</span>
          </label>)}
        </div>
        <Textarea aria-label="工作内容" placeholder="需要他们做什么？" className="min-h-28" maxLength={100000} value={text} disabled={pending} onChange={event => setText(event.target.value)} />
        <DialogFooter>
          <Button variant="secondary" disabled={pending} onClick={() => setOpen(false)}>取消</Button>
          <Button disabled={pending || !available || !text.trim()} onClick={() => void submit()}>开始工作</Button>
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
