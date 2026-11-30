/*
 * [OUTPUT]: 普通/执行消息共用资料卡与rounded-md头像触发器，不传独立round覆盖。
 * [OUTPUT]: 消息头像打开员工资料，实时回复按员工状态播放。预留顶栏组件也可复用资料卡。
 * [INPUT]: 当前员工与已绑定资料快照、头像所在位置、配置导航回调、共享 Avatar/Popover/Separator。
 * [OUTPUT]: 点击头像查看姓名、职责和技能/知识资料，底部配置按钮通过原触发器跳转该员工配置。
 * [POS]: 单聊/群聊消息与群标题共用的员工资料浮层，复用系统 Soft 皮肤。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import type { DigitalAgent, Resource } from '@boai/shared/domain'
import { useRef, useState } from 'react'
import { Avatar } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'
import { ConversationAvatar, type AvatarActivity } from './conversation-avatar'

export function AgentInfoPopover({ agent, resources, onConfigure, placement = 'message', activity }: { activity?: AvatarActivity; agent: DigitalAgent; resources: Resource[]; onConfigure(): void; placement?: 'message' | 'toolbar' | 'member' }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const triggerClass = { message: 'message-avatar-trigger rounded-md', toolbar: 'toolbar-conversation-tab', member: 'conversation-member-row' }[placement]
  const names = (ids: string[]) => ids.map(id => resources.find(resource => resource.id === id)?.name ?? '资料已移除').join('、') || '未绑定'
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger render={<Button ref={trigger} variant="ghost" size={placement === 'message' ? 'icon' : 'content'} className={triggerClass} aria-label={`查看 ${agent.name} 的资料`} title={agent.name} />}>
      {activity && agent.avatar?.kind !== 'image' ? <ConversationAvatar employee={agent} activity={activity} /> : <Avatar name={agent.name} seed={agent.id} avatar={agent.avatar} color={agent.color} />}
      {placement !== 'message' && <span className="truncate">{agent.name}</span>}
    </PopoverTrigger>
    <PopoverContent side={placement === 'toolbar' ? 'bottom' : 'right'} align="start" className="agent-info-popover w-72 max-w-[calc(100vw-24px)] gap-3 p-4">
      <div className="agent-info-heading">
        <Avatar name={agent.name} seed={agent.id} avatar={agent.avatar} color={agent.color} />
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
