/*
 * [INPUT]: 会话详情、消息和运行领域类型。
 * [OUTPUT]: 按创建时间和身份排序，按原用户消息投影已持久化中断；不推断执行/交付，不生成消息或续跑。
 * [POS]: apps/electron/src/renderer/pages/conversations/activity.ts。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import type { ConversationDetail, Message } from '@boai/shared/domain'

export function byCreatedAt<T extends { createdAt: string; id: string }>(a: T, b: T) {
  return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)
}

/** A message keeps its own historical turn; another request cannot explain its interruption. */
export function interruptedTriggerTurn(detail: Pick<ConversationDetail, 'conversation' | 'turns'>, message: Message) {
  if (message.senderType !== 'user' || message.conversationId !== detail.conversation.id) return undefined
  const turns = (detail.turns ?? []).filter(turn => turn.conversationId === message.conversationId && turn.triggerMessageId === message.id)
  const turn = message.turnId ? turns.find(turn => turn.id === message.turnId) : [...turns].sort(byCreatedAt).at(-1)
  return turn?.status === 'interrupted' ? turn : undefined
}
