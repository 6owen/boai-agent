/*
 * [INPUT]: Current group, assigned work conversations and employees with earlier group work.
 * [OUTPUT]: Browse and continue a worker's chat in the existing right panel without navigating the main chat.
 * [POS]: Group side chat, using the same conversation window and composer as channel chat.
 * [PROTOCOL]: Update this header and the directory map when changing the panel.
 */
import { useState, type ReactNode } from 'react'
import type { Conversation, DigitalAgent } from '@boai/shared/domain'
import type { DesktopApi } from '@boai/shared/ipc'
import { Button } from '@/components/ui/button'
import { Banner, Loading } from '@/components/common'
import { useConversationWindow } from './use-conversation-window'
import type { ChannelChatWindow } from './channels-tab'

export function GroupSessions({ api, group, sessions, employees, workers, active, onMaterials, renderChat, initialId, focusMessage, focusApproval }: {
  api: DesktopApi; group: Conversation; sessions: Conversation[]; employees: DigitalAgent[]; workers: string[]; active: boolean
  onMaterials: Parameters<typeof useConversationWindow>[0]['onMaterials']
  renderChat(window: ChannelChatWindow, worker?: DigitalAgent): ReactNode
  initialId?: string; focusMessage?: ChannelChatWindow['focusMessage']; focusApproval?: ChannelChatWindow['focusApproval']
}) {
  const [selected, select] = useState(initialId)
  const rows = [
    ...sessions.map(room => ({
      id: room.id, room, worker: undefined, name: employees.find(agent => agent.id === room.agentIds[0])?.name ?? room.title.split(' · ')[0],
      subject: room.title.replace(/^.*? · /, ''), status: room.groupWork?.archived ? '已归档' : room.activity === 'waiting_approval' ? '待批准'
        : room.activity === 'failed' ? '执行失败' : room.activity === 'running' ? '执行中' : room.activity === 'queued' ? '排队中' : '',
    })),
    ...workers.flatMap(id => {
      const worker = employees.find(employee => employee.id === id)
      return worker ? [{ id: 'worker/' + id, room: group, worker, name: worker.name, subject: '群内会话', status: '' }] : []
    }),
  ]
  const row = rows.find(item => item.id === selected) ?? rows[0]
  const { window, error } = useConversationWindow({ api, id: row?.room.id, active, chatActive: active, available: !!row, onMaterials,
    target: { requestId: row?.id ?? group.id, ...(row?.id === initialId ? { focusMessage, focusApproval } : {}) } })
  return <div className="channel-workspace flex-col" role="region" aria-label="员工会话" hidden={!active}>
    <div className="flex max-h-[32%] shrink-0 flex-col gap-0.5 overflow-y-auto border-b border-[var(--border)] p-2">
      {rows.map(item => <Button key={item.id} variant="ghost" size="content" aria-current={row === item ? 'page' : undefined}
        aria-label={item.name + ' · ' + item.subject} title={item.name + ' · ' + item.subject}
        className="w-full min-w-0 shrink-0 px-2 py-1.5 aria-[current=page]:bg-[var(--selection)]" onClick={() => select(item.id)}>
        <span className="flex w-full min-w-0 items-center gap-2 text-left">
          <span className="max-w-[40%] truncate font-medium">{item.name}</span>
          <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{item.subject}</span>
          {item.status && <span className="shrink-0 text-xs text-muted-foreground">{item.status}</span>}
        </span>
      </Button>)}
    </div>
    <div className="conversation-stage channel-chat-stage">
      {error && <Banner>{error}</Banner>}
      {row && window ? renderChat(window, row.worker) : row && !error && <Loading>正在载入会话…</Loading>}
    </div>
  </div>
}
