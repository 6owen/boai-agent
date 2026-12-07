/*
 * [INPUT]: An employee topic, its durable resume reference, launch configuration and current turn.
 * [OUTPUT]: Successive submissions to the same native agent with only the active turn's BOAI services.
 * [POS]: ClaudeEmployeeEngine owns the live handles. Each driver owns its CLI and turn loop.
 */
import { createMastraClaudeDriver, isMastraClaudeReference } from './mastra-acp'
import { ClaudeWorkerStandby, createPaseoSessionDriver, type PaseoSessionOptions } from '@boai/runtime-plugins/paseo'
import type { RuntimeProvider, RuntimeServices, RuntimeSessionInput } from '@boai/runtime-plugin-sdk'

// Each idle topic retains an entire native CLI and daemon. Eviction preserves its durable resume reference.
const MAX_IDLE_TOPICS = 4

type Driver = ReturnType<typeof createPaseoSessionDriver> | ReturnType<typeof createMastraClaudeDriver>
type Opened = Awaited<ReturnType<RuntimeProvider['openSession']>>
type Answer = Awaited<ReturnType<Driver['submit']>>
type Turn = { services: RuntimeServices; abort(reason: unknown): void }
type TopicRequest = {
  employeeId: string; conversationId: string; signature: string; options: PaseoSessionOptions; mastra?: boolean
  input: RuntimeSessionInput & { ephemeral?: boolean }; retain: boolean
}

class LiveTopic {
  readonly controller = new AbortController()
  readonly driver: Driver
  opened?: Opened
  turn?: Turn
  private closing?: Promise<void>
  constructor(readonly employeeId: string, readonly conversationId: string, readonly signature: string,
    launch: RuntimeServices['launch'], options: PaseoSessionOptions, mastra: boolean) {
    const active = () => {
      this.controller.signal.throwIfAborted()
      if (!this.turn) throw new Error('Claude 话题当前没有活动运行')
      this.turn.services.signal.throwIfAborted()
      return this.turn.services
    }
    const driver = mastra ? createMastraClaudeDriver : createPaseoSessionDriver
    this.driver = driver({
      launch, signal: this.controller.signal,
      emit: event => active().emit(event),
      tool: async (...args) => active().tool(...args),
      action: async request => active().action(request),
    }, options)
  }
  close() {
    if (!this.closing) {
      this.controller.abort(new Error('Claude 话题已关闭'))
      this.turn?.abort(this.controller.signal.reason)
      this.closing = this.driver.closeSession()
    }
    return this.closing
  }
}

export class ClaudeLiveTopics {
  private readonly topics = new Map<string, LiveTopic>()
  private closed = false
  private standby?: ClaudeWorkerStandby

  prepare(employeeId: string, conversationId: string | undefined, bundle: string) {
    if (process.env.BOAI_CLAUDE_DRIVER === 'mastra-acp' || this.closed || (conversationId && this.topics.has(JSON.stringify([employeeId, conversationId])))) return
    this.standby ??= new ClaudeWorkerStandby()
    this.standby.prepare(bundle)
  }

  async use(request: TopicRequest, turn: Turn, run: (driver: Driver, session: Opened) => Promise<Answer>) {
    if (this.closed) throw new Error('Claude 员工引擎已关闭')
    turn.services.signal.throwIfAborted()
    const { employeeId, conversationId, signature, options, input, retain } = request
    const key = input.ephemeral ? crypto.randomUUID() : JSON.stringify([employeeId, conversationId])
    const previous = this.topics.get(key)
    if (previous?.turn) throw new Error('Claude 原话题仍有活动运行')
    const reuse = previous && input.resumeRef && previous.opened?.resumeRef === input.resumeRef
      && previous.signature === signature && !previous.controller.signal.aborted && previous.driver.readyToReuse()
    const mastra = isMastraClaudeReference(input.resumeRef) || (!input.resumeRef && request.mastra === true)
    const createTopic = () => new LiveTopic(employeeId, conversationId, signature, turn.services.launch, retain ? { ...options, standby: this.standby } : options, mastra)
    let topic = reuse ? previous : createTopic()
    // Reserve synchronously so concurrent cold starts cannot open two providers for a topic.
    this.topics.set(key, topic)
    topic.turn = turn
    const onAbort = () => topic.controller.abort(turn.services.signal.reason)
    turn.services.signal.addEventListener('abort', onAbort, { once: true })
    let completed = false
    try {
      if (previous && previous !== topic) await previous.close()
      topic.controller.signal.throwIfAborted()
      if (topic.opened) {
        try { await topic.driver.updateCliEnvironment(options.env ?? {}) }
        catch {
          // The idle provider may have lost its live Query. No user input has been sent yet.
          topic.controller.signal.throwIfAborted()
          const stale = topic
          stale.turn = undefined
          topic = createTopic()
          topic.turn = turn
          this.topics.set(key, topic)
          await stale.close()
          topic.controller.signal.throwIfAborted()
        }
      }
      topic.opened ??= await topic.driver.openSession(input)
      const answer = await run(topic.driver, topic.opened)
      await topic.driver.finishTurn?.()
      topic.controller.signal.throwIfAborted()
      completed = true
      return answer
    } catch (error) {
      turn.abort(error)
      throw error
    } finally {
      turn.services.signal.removeEventListener('abort', onAbort)
      topic.turn = undefined
      if (!completed || !retain || !topic.opened?.resumeRef || topic.controller.signal.aborted) await this.release(key, topic)
      else {
        this.topics.delete(key)
        this.topics.set(key, topic)
        const idle = Array.from(this.topics).filter(([, entry]) => !entry.turn && !entry.controller.signal.aborted)
        // Evicting an unrelated idle process cannot change the receipt for this completed submission.
        await Promise.allSettled(idle.slice(0, Math.max(0, idle.length - MAX_IDLE_TOPICS)).map(([id, entry]) => this.release(id, entry)))
      }
    }
  }

  private async release(key: string, topic: LiveTopic) {
    try { await topic.close() }
    finally { if (this.topics.get(key) === topic) this.topics.delete(key) }
  }
  private async closeMatching(matches: (topic: LiveTopic) => boolean) {
    await Promise.all(Array.from(this.topics, ([key, topic]) => matches(topic) ? this.release(key, topic) : undefined))
  }
  closeConversation(id: string) { return this.closeMatching(topic => topic.conversationId === id) }
  closeEmployee(id: string, conversationId?: string) {
    return this.closeMatching(topic => topic.employeeId === id && (!conversationId || topic.conversationId === conversationId))
  }
  close() { this.closed = true; this.standby?.close(); return this.closeMatching(() => true) }
}
