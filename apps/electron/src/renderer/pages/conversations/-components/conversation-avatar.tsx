/*
 * [OUTPUT]: 正在回复的员工头像使用实际运行状态，完成和受阻到期后回到消息头像。
 * [INPUT]: 当前会话、员工与真实运行/轮次状态，共享头像播放偏好。
 * [OUTPUT]: 聊天标题按当前会话的空闲、思考、工作和完成状态播放员工或群头像。完成播放一轮后恢复空闲。
 * [POS]: 聊天中的数字员工头像及标题状态。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { useEffect, useMemo, useState } from 'react'
import type { AgentRun, Conversation, ConversationDetail, DigitalAgent, DiscussionTurn } from '@boai/shared/domain'
import type { ConversationView } from '@boai/shared/domain/reading'
import type { AvatarMotionState } from '@/assets/avatars'
import { Avatar } from '@/components/common'
import { useAvatarMotion } from '@/components/common/use-avatar-motion'
import { byCreatedAt } from '../activity'

export interface AvatarActivity<State extends AvatarMotionState = AvatarMotionState> { state: State; until?: number }
const idle = { state: 'idle' } as const
const chatStateLabels = { idle: '空闲', thinking: '思考中', working: '工作中', done: '已完成' }
type ChatAvatarState = keyof typeof chatStateLabels
export type ChatActivityView = Pick<ConversationView, 'conversation' | 'runs' | 'turns' | 'messages' | 'thinkingRunIds'>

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

export function replyAvatarActivity(run: AgentRun, thinking = false): AvatarActivity | undefined {
  if (thinking && run.status === 'running') return { state: 'thinking' }
  const activity = runAvatarActivity(run)
  if (run.status === 'queued' || run.status === 'running' || run.status === 'waiting_approval') return activity
  // Never leave a historical message in a persistent waiting or blocked pose.
  if (activity.until !== undefined && activity.until > Date.now()) return activity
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

function lastEvent<T extends { createdAt: string; finishedAt?: string }>(events: T[]) {
  return events.reduce<T | undefined>((last, event) =>
    !last || (event.finishedAt ?? event.createdAt) >= (last.finishedAt ?? last.createdAt) ? event : last, undefined)
}

export function chatAvatarActivity(detail?: ChatActivityView | null, overview?: Conversation['activity']): AvatarActivity<ChatAvatarState> {
  if (!detail) {
    if (overview === 'running') return { state: 'working' }
    if (overview === 'queued') return { state: 'thinking' }
    return idle
  }
  const roomId = detail.conversation.id
  const runs = detail.runs.filter(run => run.conversationId === roomId && run.phase !== 'memory')
  const turns = detail.turns?.filter(turn => turn.conversationId === roomId && !turn.queueRemoved) ?? []
  const liveRuns = runs.filter(run => run.status === 'running' || run.status === 'queued' || run.status === 'waiting_approval')
  const activeTurnIds = new Set(liveRuns.map(run => run.turnId))
  const liveStates = liveRuns.map(run => run.status === 'running' && detail.thinkingRunIds?.includes(run.id) ? 'thinking' : runAvatarActivity(run).state)
  for (const turn of turns) {
    if (!activeTurnIds.has(turn.id) && ['queued', 'evaluating', 'executing', 'responding'].includes(turn.status)) {
      liveStates.push(turnAvatarActivity(turn).state)
    }
  }
  if (liveStates.includes('working')) return { state: 'working' }
  // A streaming placeholder can coexist with its queued or paused run. The run owns its phase.
  const streaming = detail.messages.some(message => message.conversationId === roomId && message.senderType === 'agent' && message.status === 'streaming' &&
    !detail.runs.some(run => run.conversationId === roomId && (run.id === message.runId || run.messageId === message.id)))
  if (streaming) return { state: 'working' }
  if (liveStates.includes('thinking')) return { state: 'thinking' }
  if (liveStates.includes('waiting')) return idle

  const turn = lastEvent(turns)
  const run = lastEvent(runs.filter(run => run.phase !== 'decision' && run.phase !== 'coordination'))
  // A completed member run does not finish its turn. Legacy direct chats can have runs without turns.
  let result: AvatarActivity
  if (turn && (!run || turn.id === run.turnId || (turn.finishedAt ?? turn.createdAt) >= (run.finishedAt ?? run.createdAt))) {
    if (detail.conversation.kind === 'direct' && run?.turnId === turn.id && run.disposition && run.disposition !== 'delivered') return idle
    result = turnAvatarActivity(turn)
  } else {
    result = run ? runAvatarActivity(run) : idle
  }
  return result.state === 'done' ? { state: 'done', until: result.until } : idle
}

function useCurrentAvatarState<State extends AvatarMotionState>({ state, until }: AvatarActivity<State>): State | 'idle' {
  const [expired, setExpired] = useState<number>()
  const playingTerminal = until !== undefined && until > Date.now() && expired !== until
  useEffect(() => {
    if (!playingTerminal || until === undefined) return
    const timer = window.setTimeout(() => setExpired(until), Math.max(0, until - Date.now()))
    return () => window.clearTimeout(timer)
  }, [playingTerminal, until])
  return until !== undefined && !playingTerminal ? 'idle' : state
}

export function ConversationAvatar({ employee, activity, message = false }: { employee: DigitalAgent; activity?: AvatarActivity; message?: boolean }) {
  const current = useCurrentAvatarState(activity ?? idle)
  return <Avatar name={employee.name} avatar={employee.avatar} seed={employee.id} color={employee.color}
    mode={message && current === 'idle' ? 'message' : 'focus'} motion={current} />
}

export function useChatAvatarStatus(detail: ChatActivityView | null | undefined, overview: Conversation['activity'], active: boolean) {
  const activity = useMemo(() => chatAvatarActivity(detail, overview), [detail, overview])
  const state = useCurrentAvatarState(activity)
  const motion = useAvatarMotion() && active ? state : undefined
  return { motion, label: `会话状态：${chatStateLabels[state]}` }
}
