/*
 * [INPUT]: Provider output events and an employee execution feed.
 * [OUTPUT]: Text, reasoning and native tool activity for the original run.
 * [POS]: Shared event projection for RuntimeProvider-backed conversations.
 */
import type { RuntimeEvent } from '@boai/runtime-plugin-sdk'
import type { EngineContext } from '../../contracts'
import { nativeActivity } from '../native-events'

export async function projectRuntimeOutput(context: EngineContext, event: RuntimeEvent) {
  if (event.type === 'reasoning.started') context.onReasoningStarted?.()
  else if (event.type === 'message.delta' || event.type === 'reasoning.delta') await context.onExecutionEvent?.({ id: event.id, eventType: event.type === 'message.delta' ? 'agent.text.block' : 'agent.reasoning.block', payload: { text: '' }, appendText: event.delta })
  else if (event.type === 'message.completed') await context.onExecutionEvent?.({ id: event.id, eventType: 'agent.text.block', payload: { itemId: event.id, text: event.text } })
  else if (event.type === 'tool.started' || event.type === 'tool.updated' || event.type === 'tool.completed') {
    const completed = event.type === 'tool.completed'
    await context.onExecutionEvent?.(nativeActivity(event.id, { name: event.name, input: event.input, result: event.output, isError: event.failed }, completed))
  }
}
