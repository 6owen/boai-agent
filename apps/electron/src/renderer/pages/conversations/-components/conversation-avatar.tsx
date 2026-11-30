/*
 * [INPUT]: 当前会话、员工与真实运行/轮次状态，窗口可见性和减少动态偏好。
 * [OUTPUT]: 员工自己的状态 WebP，终态播放一轮后恢复空闲，隐藏、未活跃或减少动态时使用 PNG。
 * [POS]: 聊天中的数字员工头像展示。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { AgentRun, ConversationDetail, DigitalAgent, DiscussionTurn } from '@boai/shared/domain'
import type { AvatarMotionState } from '@/assets/avatars'
import { Avatar } from '@/components/common'
import { byCreatedAt } from '../activity'

export interface AvatarActivity { state: AvatarMotionState; until?: number }
const idle: AvatarActivity = { state: 'idle' }

function terminal(state: 'blocked' | 'done', finishedAt?: string): AvatarActivity {
  if (!finishedAt) return idle
  const until = Date.parse(finishedAt) + (state === 'blocked' ? 3600 : 5400)
  return Number.isFinite(until) ? { state, until } : idle
}

export function runAvatarActivity(run: AgentRun): AvatarActivity {
  switch (run.status) {
    case 'queued': return { state: 'thinking' }
    case 'running': return { state: run.phase === 'decision' || run.phase === 'coordination' ? 'thinking' : 'working' }
    case 'waiting_approval': return { state: 'waiting' }
    case 'failed':
    case 'interrupted': return terminal('blocked', run.finishedAt)
    case 'completed':
      if (run.disposition === 'waiting' || run.disposition === 'blocked') return { state: run.disposition }
      if (run.disposition === 'progress' || run.disposition === 'no_progress') return idle
      return terminal('done', run.finishedAt)
    case 'cancelled': return idle
  }
}

function turnAvatarActivity(turn: DiscussionTurn): AvatarActivity {
  switch (turn.status) {
    case 'queued':
    case 'evaluating': return { state: 'thinking' }
    case 'executing':
    case 'responding': return { state: 'working' }
    case 'waiting_user': return { state: 'waiting' }
    case 'budget_exhausted':
    case 'failed':
    case 'interrupted': return terminal('blocked', turn.finishedAt)
    case 'completed': return terminal('done', turn.finishedAt)
    case 'cancelled': return idle
  }
}

export function employeeAvatarActivity(detail: ConversationDetail, employeeId: string): AvatarActivity {
  const room = detail.conversation
  const runs = detail.runs.filter(run => run.conversationId === room.id && run.agentId === employeeId && run.phase !== 'memory')
    .sort((a, b) => byCreatedAt(b, a))
  const live = runs.find(run => run.status === 'waiting_approval') ?? runs.find(run => run.status === 'running') ?? runs.find(run => run.status === 'queued')
  if (live) return runAvatarActivity(live)
  if (detail.messages.some(message => message.conversationId === room.id && message.senderType === 'agent' && message.senderId === employeeId && message.status === 'streaming')) {
    return { state: 'working' }
  }
  const latest = runs[0]
  const result = latest && latest.phase !== 'decision' ? runAvatarActivity(latest) : idle
  // A room-wide turn without an employee assignment is evidence for a direct chat only.
  if (room.kind === 'direct' && room.agentIds[0] === employeeId) {
    const turn = detail.turns?.filter(turn => turn.conversationId === room.id && !turn.queueRemoved).sort((a, b) => byCreatedAt(b, a))[0]
    if (turn && (!latest || latest.turnId === turn.id || turn.createdAt >= latest.createdAt)) {
      if (turn.id === latest?.turnId && turn.status === 'completed' && latest.disposition) return result
      return turnAvatarActivity(turn)
    }
  }
  if (detail.decisions?.some(decision => decision.agentId === employeeId && decision.userQuestion && !decision.userQuestion.answeredMessageId &&
    detail.turns?.some(turn => turn.id === decision.turnId && turn.conversationId === room.id && turn.status === 'waiting_user'))) {
    return { state: 'waiting' }
  }
  return result
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)')
const canAnimate = () => !document.hidden && !reducedMotion()?.matches
function subscribeToVisibility(changed: () => void) {
  const media = reducedMotion()
  media?.addEventListener('change', changed)
  document.addEventListener('visibilitychange', changed)
  return () => {
    media?.removeEventListener('change', changed)
    document.removeEventListener('visibilitychange', changed)
  }
}

export function ConversationAvatar({ employee, activity }: { employee: DigitalAgent; activity?: AvatarActivity }) {
  const visible = useSyncExternalStore(subscribeToVisibility, canAnimate, () => false)
  const [expired, setExpired] = useState<number>()
  const { state, until } = activity ?? idle
  const playingTerminal = until !== undefined && until > Date.now() && expired !== until
  useEffect(() => {
    if (!visible || !playingTerminal || until === undefined) return
    const timer = window.setTimeout(() => setExpired(until), Math.max(0, until - Date.now()))
    return () => window.clearTimeout(timer)
  }, [visible, playingTerminal, until])
  const current = until !== undefined && !playingTerminal ? 'idle' : state
  return <Avatar name={employee.name} avatar={employee.avatar} seed={employee.id} color={employee.color} motion={visible && activity ? current : undefined} />
}
