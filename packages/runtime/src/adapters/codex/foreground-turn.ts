/*
 * [INPUT]: The verified app-server client and a single open BOAI execution.
 * [OUTPUT]: A submitted foreground turn, an exact-target steering function and its terminal result.
 * [POS]: Native Codex foreground lifecycle. Adapted from Paseo v0.18.2
 * codex-app-server-agent.ts startTurn/steerActiveTurn. Apache-2.0, see packages/runtime-plugins/Paseo-LICENSE.txt.
 * BOAI uses the CLI turn ID for both admission and receipts, preserves source checks
 * across awaits, and drains already admitted input before releasing the process.
 * [PROTOCOL]: Update codex/.folder.md when changing submission or receipt ownership.
 */
import { randomUUID } from 'node:crypto'
import type { EngineContext } from '../../contracts'
import { object, string, type CodexClient } from './client'
import { assertCodexNativeSource } from './native-source'
import type { NativeConversationInput } from '../native-conversation'

export class CodexForegroundTurn {
  private turnId?: string
  private ended = false
  private readonly earlyTerminals = new Map<string, Record<string, unknown>>()
  private readonly steering = new Set<Promise<void>>()
  private releaseSteering?: () => void
  private resolveTerminal!: () => void
  private rejectTerminal!: (error: Error) => void
  private readonly terminal = new Promise<void>((resolve, reject) => {
    this.resolveTerminal = resolve
    this.rejectTerminal = reject
  })

  constructor() {
    // A provider may finish during the asynchronous acceptance callback.
    void this.terminal.catch(() => {})
  }

  get id() { return this.turnId }

  completed(turn: Record<string, unknown>) {
    if (typeof turn.id !== 'string' || this.ended) return
    if (!this.turnId) {
      this.earlyTerminals.set(turn.id, turn)
      return
    }
    if (turn.id !== this.turnId) return
    this.close()
    if (turn.status === 'completed') this.resolveTerminal()
    else {
      const reason = turn.error && typeof turn.error === 'object' ? (turn.error as { message?: string }).message : undefined
      this.rejectTerminal(new Error(reason ?? `Codex 本轮${turn.status === 'interrupted' ? '已中断' : '失败'}`))
    }
  }

  async run(client: CodexClient, context: EngineContext, threadId: string, input: NativeConversationInput, effort: string | undefined,
    releaseRequests: () => void) {
    context.signal.throwIfAborted()
    const result = await client.request('turn/start', { threadId, clientUserMessageId: context.triggerMessageId || randomUUID(),
      input: [{ type: 'text', text: input.prompt, text_elements: [] }, ...input.images.map(url => ({ type: 'image', url }))],
      ...(effort ? { effort } : {}) })
    const turnId = string(object(result.turn).id, '原生轮次身份')
    this.turnId = turnId
    await input.onSubmitted(threadId, turnId)
    await context.onNativeExecution?.({ sessionId: threadId, turnId, inputAccepted: true })
    releaseRequests()
    const terminal = this.earlyTerminals.get(turnId)
    this.earlyTerminals.clear()
    if (terminal) this.completed(terminal)
    if (!this.ended && context.registerNativeSteering) {
      this.releaseSteering = context.registerNativeSteering((messageId, content) => {
        const operation = this.steer(client, context, threadId, turnId, messageId, content)
        this.steering.add(operation)
        void operation.finally(() => this.steering.delete(operation)).catch(() => {})
        return operation
      })
      await context.onNativeExecution?.({ canSteer: true })
    }
    await client.wait(this.terminal)
    await Promise.all(this.steering)
    await client.drain()
    context.signal.throwIfAborted()
  }

  private async steer(client: CodexClient, context: EngineContext, threadId: string, turnId: string, messageId: string, text: string) {
    this.assertActive(context.signal, turnId)
    await assertCodexNativeSource(context)
    this.assertActive(context.signal, turnId)
    const receipt = await client.request('turn/steer', { threadId, expectedTurnId: turnId, clientUserMessageId: messageId,
      input: [{ type: 'text', text, text_elements: [] }] })
    if (receipt.turnId !== turnId) throw new Error('Codex补充回执轮次不匹配，未自动重发')
  }

  private assertActive(signal: AbortSignal, turnId: string) {
    signal.throwIfAborted()
    if (this.ended || this.turnId !== turnId) throw new Error('原生轮次已结束，未补充到下一轮')
  }

  close() {
    this.ended = true
    this.earlyTerminals.clear()
    this.releaseSteering?.()
    this.releaseSteering = undefined
  }
}
