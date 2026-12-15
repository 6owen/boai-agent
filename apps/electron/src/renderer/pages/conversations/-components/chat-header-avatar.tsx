/*
 * [OUTPUT]: 失活的聊天标题显式暂停，单人和群组继续按聊天状态播放。
 * [INPUT]: 会话成员、与最新消息共享的播放状态、资料和员工配置入口。
 * [OUTPUT]: 标题状态头像打开员工资料，群头像先选择成员。
 * [POS]: 已有会话及首次聊天共用的标题头像。
 * [PROTOCOL]: 修改时同步所属目录 .folder.md。
 */
import type { DigitalAgent, Resource } from '@boai/shared/domain'
import { Avatar } from '@/components/common'
import { GroupAvatar } from '@/components/common/group-avatar'
import { Button } from '@/components/ui/button'
import { AgentInfoPopover, GroupMembersPopover } from './agent-info-popover'
import type { ChatAvatarStatus } from './conversation-avatar'

export function ChatHeaderAvatar({ members, group, title, status, active, resources, onConfigureAgent }: {
  members: DigitalAgent[]; group?: boolean; title: string; status?: ChatAvatarStatus; active: boolean
  resources: Resource[]; onConfigureAgent(agent: DigitalAgent): void
}) {
  const { motion, label } = status ?? { motion: active ? 'idle' : undefined, label: '会话状态：空闲' } as const
  const employee = members[0]
  const portrait = group ? <GroupAvatar members={members} motion={motion} playing={motion !== undefined} /> :
    <Avatar name={employee?.name ?? title} seed={employee?.id} avatar={employee?.avatar} color={employee?.color} motion={motion} playing={motion !== undefined} />
  if (!employee || !active) return <span className="chat-header-avatar" role="img" aria-label={label} title={label}>{portrait}</span>

  const trigger = <Button data-bot-zone={group ? '' : undefined} type="button" variant="ghost" size="icon" className="chat-header-avatar rounded-md" aria-description={label} title={label}>{portrait}</Button>
  return group ? <GroupMembersPopover title={title} members={members} resources={resources} onConfigureAgent={onConfigureAgent} trigger={trigger} /> :
    <AgentInfoPopover key={employee.id} agent={employee} resources={resources} onConfigure={() => onConfigureAgent(employee)} avatarTrigger={trigger} />
}
