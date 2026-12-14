/*
 * [INPUT]: 员工运行、接收回执及按首次观察顺序排列的执行事件。
 * [OUTPUT]: 消息回执和活动行共用的接收判断、有序正文与步骤。
 * [POS]: 员工回复时间线的显示逻辑。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import type { AgentRun } from '@boai/shared/domain'
import type { ExecutionEvidence } from '@boai/shared/domain/execution'
import { messageToolItem } from './message-tool-label'

export function employeeReceivedMessage(run: AgentRun) {
  return ['codex-local', 'claude-local', 'runtime-plugin'].includes(run.backend?.kind ?? '')
    ? Boolean(run.backend?.inputAccepted || run.backend?.turnId)
    : Boolean(run.progress?.some(event => event.id === 'stage:employee_start'))
}

export function isThinkingStep(event: ExecutionEvidence) {
  return event.eventType === 'agent.reasoning.block'
}

export function messageTimeline(events: ExecutionEvidence[], finishedAt?: string) {
  const ordered: ExecutionEvidence[] = []
  const operations = new Map<string, number>()
  for (const event of events) {
    if (event.eventType === 'agent.text.block' || isThinkingStep(event)) ordered.push(event)
    else if (event.eventType.startsWith('activity.')) {
      if (['reasoning', 'agentMessage', 'userMessage', 'plan'].includes(String(messageToolItem(event).type))) continue
      const id = event.canonical?.operationId ?? event.id
      const index = operations.get(id)
      if (index === undefined) {
        operations.set(id, ordered.length)
        ordered.push(event)
      } else {
        const first = ordered[index]!
        ordered[index] = { ...event, sequence: first.sequence, createdAt: first.createdAt,
          observedTiming: { ...first.observedTiming, ...event.observedTiming } }
      }
    }
  }

  const texts: ExecutionEvidence[] = [], steps: ExecutionEvidence[] = []
  for (const [index, event] of ordered.entries()) {
    if (event.eventType === 'agent.text.block') {
      if (!event.parentId) texts.push(event)
      continue
    }
    // Older reasoning evidence has only its insertion time and the following phase.
    const step = isThinkingStep(event) ? { ...event, observedTiming: {
      startedAt: event.observedTiming?.startedAt ?? event.createdAt,
      finishedAt: event.observedTiming?.finishedAt ?? ordered[index + 1]?.createdAt ?? finishedAt,
    } } : event
    steps.push(step)
  }
  return { texts, steps }
}
