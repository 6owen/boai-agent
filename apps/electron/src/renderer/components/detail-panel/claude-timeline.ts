/*
 * [INPUT]: Claude evidence in first-observed sequence order.
 * [OUTPUT]: Public text interleaved with consecutive thinking and tool steps.
 */
import type { ExecutionEvidence } from '@boai/shared/domain/execution'
import { claudeToolItem } from './claude-tool-label'

export type ClaudeSection = { kind: 'text'; event: ExecutionEvidence } | { kind: 'steps'; id: string; steps: ExecutionEvidence[] }

export function isThinkingStep(event: ExecutionEvidence) {
  return event.eventType === 'agent.reasoning.block'
}

export function claudeTimeline(events: ExecutionEvidence[], finishedAt?: string) {
  const ordered: ExecutionEvidence[] = []
  const operations = new Map<string, number>()
  for (const event of events) {
    if (event.eventType === 'agent.text.block' || isThinkingStep(event)) ordered.push(event)
    else if (event.eventType.startsWith('activity.')) {
      if (['reasoning', 'agentMessage', 'userMessage', 'plan'].includes(String(claudeToolItem(event).type))) continue
      const id = event.canonical?.operationId ?? event.id
      const index = operations.get(id)
      if (index === undefined) {
        operations.set(id, ordered.length)
        ordered.push(event)
      } else {
        const first = ordered[index]!
        ordered[index] = { ...event, createdAt: first.createdAt,
          observedTiming: { ...first.observedTiming, ...event.observedTiming } }
      }
    }
  }

  const sections: ClaudeSection[] = [], texts: ExecutionEvidence[] = [], steps: ExecutionEvidence[] = []
  for (const [index, event] of ordered.entries()) {
    if (event.eventType === 'agent.text.block') {
      texts.push(event)
      sections.push({ kind: 'text', event })
      continue
    }
    // Older reasoning evidence has only its insertion time and the following phase.
    const step = isThinkingStep(event) ? { ...event, observedTiming: {
      startedAt: event.observedTiming?.startedAt ?? event.createdAt,
      finishedAt: event.observedTiming?.finishedAt ?? ordered[index + 1]?.createdAt ?? finishedAt,
    } } : event
    steps.push(step)
    const previous = sections.at(-1)
    if (previous?.kind === 'steps') previous.steps.push(step)
    else sections.push({ kind: 'steps', id: event.canonical?.operationId ?? event.id, steps: [step] })
  }
  return { sections, texts, steps }
}
