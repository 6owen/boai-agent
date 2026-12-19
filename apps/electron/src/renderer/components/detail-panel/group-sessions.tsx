/*
 * [OUTPUT]: 右侧使用会话页的竖向侧栏与原聊天视图，点选员工或任务在相邻聊天区续接。
 * [INPUT]: Current group, assigned work conversations and employees with earlier group work.
 * [POS]: Group side chat, using the same conversation window and composer as channel chat.
 * [PROTOCOL]: Update this header and the directory map when changing the panel.
 */
import { useState, type ReactNode } from 'react'
import type { Conversation, DigitalAgent, Message } from '@boai/shared/domain'
import type { DesktopApi } from '@boai/shared/ipc'
import { Button } from '@/components/ui/button'
import { Avatar, Banner, Loading } from '@/components/common'
import { ConversationSearch, ConversationSummary } from '@/pages/conversations/-components/conversation-list'
import { useConversationWindow } from './use-conversation-window'
import type { ChannelChatWindow } from './channels-tab'

export function GroupSessions({ api, group, sessions, employees, workers, messages, sidebarWidth, active, onMaterials, renderChat, initialId, focusMessage, focusApproval }: {
  api: DesktopApi; group: Conversation; sessions: Conversation[]; employees: DigitalAgent[]; workers: string[]; active: boolean
  messages?: Message[]; sidebarWidth: number
  onMaterials: Parameters<typeof useConversationWindow>[0]['onMaterials']
  renderChat(window: ChannelChatWindow, worker?: DigitalAgent): ReactNode
  initialId?: string; focusMessage?: ChannelChatWindow['focusMessage']; focusApproval?: ChannelChatWindow['focusApproval']
}) {
  const [selected, select] = useState(initialId)
  const [query, setQuery] = useState('')
  const search = query.trim().toLocaleLowerCase()
  const latest = new Map<string, Message>()
  for (const message of messages ?? []) {
    if (message.senderType === 'agent' && !message.groupWorkSessionIds) latest.set(message.senderId, message)
  }
  const rows = [
    ...sessions.map(room => {
      const employee = employees.find(agent => agent.id === room.agentIds[0])
      return {
        id: room.id, room, employee, preview: undefined, messageTime: room.lastMessageAt, name: employee?.name ?? room.title.split(' · ')[0],
        subject: room.title.replace(/^.*? · /, ''), status: room.groupWork?.archived ? '已归档' : room.activity === 'waiting_approval' ? '待批准'
          : room.activity === 'failed' ? '执行失败' : room.activity === 'running' ? '执行中' : room.activity === 'queued' ? '排队中' : '',
      }
    }),
    ...workers.flatMap(id => {
      const worker = employees.find(employee => employee.id === id)
      const last = latest.get(id)
      return worker ? [{ id: 'worker/' + id, room: group, employee: worker, name: worker.name, subject: '群内会话',
        messageTime: last?.createdAt, preview: last?.content, status: '' }] : []
    }),
  ]
  const row = rows.find(item => item.id === selected) ?? rows[0]
  const { window, error } = useConversationWindow({ api, id: row?.room.id, active, chatActive: active, available: !!row, onMaterials,
    target: { requestId: row?.id ?? group.id, ...(row?.id === initialId ? { focusMessage, focusApproval } : {}) } })
  return <div className="channel-workspace" role="region" aria-label="员工会话" hidden={!active}>
    <aside className="group-session-sidebar" style={{ width: sidebarWidth }}>
      <div className="conversation-list-panel">
        <div className="list-heading"><h2>会话</h2></div>
        <ConversationSearch label="搜索员工会话" query={query} setQuery={setQuery} />
        <div className="conversation-list" role="navigation" aria-label="员工会话列表" data-bot-list="">
          {rows.map(item => {
            const label = item.name + ' · ' + item.subject
            if (search && !label.toLocaleLowerCase().includes(search)) return null
            return <div className="conversation-row relative" key={item.id}>
              <Button data-bot-zone="" variant="ghost" size="content" className={row === item ? 'conversation-item selected' : 'conversation-item'}
                aria-current={row === item ? 'page' : undefined} aria-label={label} title={label} onClick={() => select(item.id)}>
                <Avatar name={item.name} seed={item.employee?.id ?? item.room.agentIds[0]} avatar={item.employee?.avatar} color={item.employee?.color} />
                <ConversationSummary title={item.name} messageTime={item.messageTime}
                  preview={item.status ? item.status + ' · ' + item.subject : item.preview || item.subject} />
              </Button>
            </div>
          })}
        </div>
      </div>
    </aside>
    <div className="conversation-stage channel-chat-stage">
      {error && <Banner>{error}</Banner>}
      {row && window ? renderChat(window, row.room.groupWork ? undefined : row.employee) : row && !error && <Loading>正在载入会话…</Loading>}
    </div>
  </div>
}
