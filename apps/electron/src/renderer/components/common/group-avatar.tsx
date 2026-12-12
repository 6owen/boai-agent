/*
 * [OUTPUT]: 列表拼图按群轮流播放小表情，聊天标题继续使用真实会话状态。
 * [OUTPUT]: 群成员领域映射保留，拼图DOM共用公共GroupAvatarView。
 * [INPUT]: 按群成员顺序排列的员工及各自头像。
 * [OUTPUT]: 最多九位成员的拼图头像，聊天标题可按会话状态播放。
 * [POS]: 会话与通讯录共享群头像。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import type { DigitalAgent } from '@boai/shared/domain'
import { GroupAvatarView } from '@boai/ui/group-avatar'
import type { AvatarMotionState } from '@/assets/avatars'
import { Avatar } from './index'
export function GroupAvatar({ members, motion, playing }: { members: DigitalAgent[]; motion?: AvatarMotionState; playing?: boolean }) {
  const mode = motion && motion !== 'idle' ? 'focus' : 'mini'
  return <GroupAvatarView members={members.slice(0, 9).map(member => ({
    id: member.id,
    content: <Avatar name={member.name} seed={member.id} avatar={member.avatar} color={member.color} mode={mode} motion={motion} playing={playing} />,
  }))} />
}
