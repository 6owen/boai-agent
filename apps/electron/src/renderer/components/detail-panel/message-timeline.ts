/*
 * [INPUT]: Employee execution evidence in first-observed sequence order.
 * [OUTPUT]: Ordered employee text blocks and the steps for the message footer.
 */
import type { ExecutionEvidence } from '@boai/shared/domain/execution'
import { messageToolItem } from './message-tool-label'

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
