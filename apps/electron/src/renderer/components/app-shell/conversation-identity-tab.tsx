/*
 * [INPUT]: 当前主会话或首发草稿、员工资料与该会话的执行状态。
 * [OUTPUT]: 预留的顶栏玻璃标签。启用时单聊打开员工资料，群聊打开成员列表。
 * [POS]: 桌面顶栏的当前聊天身份，复用消息资料卡和群头像布局。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { useId, type CSSProperties, type ReactNode } from 'react'
import type { Conversation, ConversationDetail, DigitalAgent, Resource } from '@boai/shared/domain'
import { isChannelConversation } from '@boai/shared/domain/conversation-list'
import { GroupAvatarView } from '@boai/ui/group-avatar'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { AgentInfoPopover } from '@/pages/conversations/-components/agent-info-popover'
import { ConversationAvatar, employeeAvatarActivity } from '@/pages/conversations/-components/conversation-avatar'
import glassMap from './toolbar-glass-map.svg?inline'
import './conversation-identity-tab.css'

// React Bits Glass Surface uses a displacement map on the backdrop. This single capsule uses a fixed rim.
// https://www.reactbits.dev/components/glass-surface
function ToolbarGlass({ children }: { children: ReactNode }) {
  const filter = useId()
  return <div className="toolbar-conversation-identity" style={{ '--toolbar-refraction': `url("#${filter}")` } as CSSProperties}>
    <svg className="pointer-events-none absolute size-0" aria-hidden="true" focusable="false">
      <defs><filter id={filter} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feImage href={glassMap} width="100%" height="100%" preserveAspectRatio="none" result="rim" />
        <feDisplacementMap in="SourceGraphic" in2="rim" scale="9" xChannelSelector="R" yChannelSelector="G" />
      </filter></defs>
    </svg>
    {children}
  </div>
}

interface Props {
  active?: boolean
  conversation?: Conversation
  draftEmployeeId?: string
  detail?: ConversationDetail | null
  agents: DigitalAgent[]
  resources: Resource[]
  onConfigureAgent(agent: DigitalAgent): void
}

export function ConversationIdentityTab({ active = true, conversation, draftEmployeeId, detail, agents, resources, onConfigureAgent }: Props) {
  const room = draftEmployeeId ? undefined : conversation
  const activity = (member: DigitalAgent) => {
    if (!active) return undefined
    return detail && detail.conversation.id === room?.id ? employeeAvatarActivity(detail, member.id) : { state: 'idle' as const }
  }
  if (room?.kind !== 'group' || isChannelConversation(room)) {
    const employee = agents.find(agent => agent.id === (draftEmployeeId ?? room?.agentIds[0]))
    if (!employee) return null
    return <ToolbarGlass><AgentInfoPopover placement="toolbar" agent={employee} activity={activity(employee)}
      resources={resources} onConfigure={() => onConfigureAgent(employee)} /></ToolbarGlass>
  }

  const members = room.agentIds.flatMap(id => agents.find(agent => agent.id === id) ?? [])
  return <ToolbarGlass>
    <Popover>
      <PopoverTrigger render={<Button variant="ghost" size="content" className="toolbar-conversation-tab" aria-label={`查看 ${room.title} 的成员`} title={room.title} />}>
        <GroupAvatarView members={members.slice(0, 9).map(member => ({ id: member.id, content: <ConversationAvatar employee={member} activity={activity(member)} /> }))} />
        <span className="truncate">{room.title}</span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-52">
        <PopoverTitle>群聊成员</PopoverTitle>
        <div className="grid max-h-[min(18rem,var(--available-height))] gap-0.5 overflow-y-auto" role="group" aria-label="群聊成员">
          {members.map(member => <AgentInfoPopover key={member.id} agent={member} placement="member" resources={resources} onConfigure={() => onConfigureAgent(member)} />)}
        </div>
      </PopoverContent>
    </Popover>
  </ToolbarGlass>
}
