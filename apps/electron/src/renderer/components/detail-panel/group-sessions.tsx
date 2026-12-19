/*
 * [INPUT]: Current group, assigned work conversations and employees with earlier group work.
 * [OUTPUT]: 标题右侧的菜单切换本群员工会话，保留当前聊天、草稿和任务归属。
 * [POS]: Group side chat, using the same conversation window and composer as channel chat.
 * [PROTOCOL]: Update this header and the directory map when changing the panel.
 */
import { useState, type ReactNode } from 'react'
import type { Conversation, DigitalAgent } from '@boai/shared/domain'
import type { DesktopApi } from '@boai/shared/ipc'
import { Avatar, Banner, Loading } from '@/components/common'
import { Check, ChevronDownIcon } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ConversationHeaderLayout } from '@/pages/conversations/-components/conversation-header'
import { useConversationWindow } from './use-conversation-window'
import type { ChannelChatWindow } from './channels-tab'

export function GroupSessions({ api, group, sessions, employees, workers, active, onMaterials, renderChat, initialId, focusMessage, focusApproval }: {
  api: DesktopApi; group: Conversation; sessions: Conversation[]; employees: DigitalAgent[]; workers: string[]; active: boolean
  onMaterials: Parameters<typeof useConversationWindow>[0]['onMaterials']
  renderChat(window: ChannelChatWindow, worker?: DigitalAgent): ReactNode
  initialId?: string; focusMessage?: ChannelChatWindow['focusMessage']; focusApproval?: ChannelChatWindow['focusApproval']
}) {
  const [selected, select] = useState(initialId)
  const [open, setOpen] = useState(false)
  const rows = [
    ...sessions.map(room => ({
      id: room.id, room, employee: employees.find(agent => agent.id === room.agentIds[0]), label: room.title,
    })),
    ...workers.flatMap(id => {
      const employee = employees.find(agent => agent.id === id)
      return employee ? [{ id: 'worker/' + id, room: group, employee, label: employee.name + ' · 群内会话' }] : []
    }),
  ]
  const row = rows.find(item => item.id === selected) ?? rows[0]
  const { window, error } = useConversationWindow({ api, id: row?.room.id, active, chatActive: active, available: !!row, onMaterials,
    target: { requestId: row?.id ?? group.id, ...(row?.id === initialId ? { focusMessage, focusApproval } : {}) } })
  const title = row?.room.groupWork ? row.label : row?.employee?.name
  return <div className="channel-workspace" role="region" aria-label="员工会话" hidden={!active}>
    <div className="conversation-stage channel-chat-stage relative">
      <ConversationHeaderLayout title={title ?? '员工会话'}>
        {active && row && <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger render={<Button variant="ghost" size="icon-sm" aria-label="切换员工会话" />}><ChevronDownIcon /></PopoverTrigger>
          <PopoverContent align="end" aria-label="员工会话列表" className="max-h-[min(22rem,var(--available-height))] gap-0.5 overflow-y-auto p-1"
            onKeyDown={event => { if (event.key === 'Escape') event.stopPropagation() }}>
            {rows.map(item => <Button key={item.id} variant="ghost" size="content" title={item.label} aria-label={item.label}
              aria-current={row === item ? 'page' : undefined} className="flex w-full min-w-0 shrink-0 items-center gap-2 px-2 py-1.5 aria-[current=page]:bg-muted"
              onClick={() => { select(item.id); setOpen(false) }}>
              <Avatar small name={item.employee?.name ?? item.label} seed={item.room.agentIds[0]} avatar={item.employee?.avatar} color={item.employee?.color} />
              <span className="min-w-0 flex-1 truncate text-left">{item.label}</span>
              {item.room.groupWork?.archived && <span className="text-muted-foreground">已归档</span>}
              {row === item && <Check className="size-4 shrink-0" />}
            </Button>)}
          </PopoverContent>
        </Popover>}
      </ConversationHeaderLayout>
      {error && <Banner>{error}</Banner>}
      {row && window ? renderChat(window, row.room.groupWork ? undefined : row.employee) : row && !error && <Loading>正在载入会话…</Loading>}
    </div>
  </div>
}
