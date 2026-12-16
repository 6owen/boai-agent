/*
 * [OUTPUT]: 仅动态角色在最新消息跟随整页视线与执行状态，历史消息悬停互动，生肖与上传图片保持静态。
 * [OUTPUT]: 普通/执行消息共用资料卡与rounded-md头像触发器，不传独立round覆盖。
 * [OUTPUT]: 消息和聊天标题共用员工资料卡；群头像展开成员后同样打开该员工的资料。
 * [INPUT]: 当前员工与已绑定资料快照、头像所在位置、配置导航回调、共享 Avatar/Popover/Separator。
 * [OUTPUT]: 点击头像查看姓名、职责和技能/知识资料，底部配置按钮通过原触发器跳转该员工配置。
 * [POS]: 单聊/群聊消息与群标题共用的员工资料浮层，复用系统 Soft 皮肤。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import type { DigitalAgent, Resource } from '@boai/shared/domain'
import { resolveEmployeeAvatar } from '@boai/shared/domain/avatars'
import { useRef, useState, type ReactElement } from 'react'
import { Avatar } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'
import { ConversationAvatar, type AvatarActivity, type ChatAvatarStatus } from './conversation-avatar'

export function AgentInfoPopover({ agent, resources, onConfigure, placement = 'message', activity, motion, playing = true, avatarTrigger }: {
  agent: DigitalAgent; resources: Resource[]; onConfigure(): void
  avatarTrigger?: ReactElement; placement?: 'message' | 'toolbar' | 'member'
  activity?: AvatarActivity; motion?: ChatAvatarStatus['motion']; playing?: boolean
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const triggerClass = { message: 'message-avatar-trigger rounded-md', toolbar: 'toolbar-conversation-tab', member: 'conversation-member-row' }[placement]
  const mode = motion || placement === 'toolbar' ? 'focus' : placement === 'member' ? 'list' : 'message'
  const names = (ids: string[]) => ids.map(id => resources.find(resource => resource.id === id)?.name ?? '资料已移除').join('、') || '未绑定'
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger ref={trigger} aria-label={`查看 ${agent.name} 的资料`} render={avatarTrigger ?? <Button variant="ghost"
      data-bot-zone={placement === 'member' ? '' : undefined} size={placement === 'message' ? 'icon' : 'content'} className={triggerClass} title={agent.name}>
      {playing && activity && resolveEmployeeAvatar(agent.avatar, agent.id).kind === 'bot'
        ? <ConversationAvatar employee={agent} activity={activity} />
        : <Avatar name={agent.name} seed={agent.id} avatar={agent.avatar} color={agent.color} mode={mode} motion={motion} playing={playing} />}
      {placement !== 'message' && <span className="truncate">{agent.name}</span>}
    </Button>} />
    <PopoverContent side={avatarTrigger || placement === 'toolbar' ? 'bottom' : 'right'} align="start" className="agent-info-popover w-72 max-w-[calc(100vw-24px)] gap-3 p-4">
      <div className="agent-info-heading">
        <Avatar mode="focus" name={agent.name} seed={agent.id} avatar={agent.avatar} color={agent.color} />
        <div className="agent-info-identity"><PopoverTitle>{agent.name}</PopoverTitle></div>
      </div>
      <PopoverDescription>{agent.role || 'AI 员工'}</PopoverDescription>
      <Separator />
      <dl className="agent-info-facts">
        <div><dt>技能</dt><dd>{names(agent.skillIds)}</dd></div>
        <div><dt>知识库</dt><dd>{names(agent.knowledgeIds)}</dd></div>
      </dl>
      <Separator />
      <Button variant="secondary" size="sm" onClick={() => { setOpen(false); trigger.current?.focus({ preventScroll: true }); onConfigure() }}>配置 Agent</Button>
    </PopoverContent>
  </Popover>
}

export function GroupMembersPopover({ title, members, resources, onConfigureAgent, trigger }: {
  title: string; members: DigitalAgent[]; resources: Resource[]; onConfigureAgent(agent: DigitalAgent): void; trigger: ReactElement
}) {
  return <Popover>
    <PopoverTrigger aria-label={`查看 ${title} 的成员`} render={trigger} />
    <PopoverContent align="start" className="w-52">
      <PopoverTitle>群聊成员</PopoverTitle>
      <div className="grid max-h-[min(18rem,var(--available-height))] gap-0.5 overflow-y-auto" data-bot-list="" role="group" aria-label="群聊成员">
        {members.map(member => <AgentInfoPopover key={member.id} agent={member} placement="member" resources={resources} onConfigure={() => onConfigureAgent(member)} />)}
      </div>
    </PopoverContent>
  </Popover>
}
