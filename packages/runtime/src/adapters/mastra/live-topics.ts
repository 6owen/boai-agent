/*
 * [INPUT]: A verified topic binding and the active turn's product callbacks.
 * [OUTPUT]: Release idle topics on child exit, inactivity or eviction. Active turns have no time limit.
 * [OUTPUT]: Reuse only the matching live Mastra connection, with bounded idle processes.
 * [POS]: AppService-scoped ACP instance ownership. Durable receipts live in NativeSessions.
 * [PROTOCOL]: Update Header and .folder.md with lifecycle changes.
 */
import { openAcpSession, type EmployeeAcp, type AcpOptions } from '@boai/runtime-plugins/mastra-acp'
import type { RuntimeServices, RuntimeSessionInput } from '@boai/runtime-plugin-sdk'

type Turn = { services: RuntimeServices; abort(reason: unknown): void }
type Topic = {
  employeeId: string; conversationId: string; runtime: string; signature: string
  idle?: NodeJS.Timeout
  controller: AbortController; turn?: Turn; session?: EmployeeAcp; closing?: Promise<void>
}
type Request = Pick<Topic, 'employeeId' | 'conversationId' | 'runtime' | 'signature'> & {
  options: AcpOptions; input: RuntimeSessionInput & { ephemeral?: boolean }; retain: boolean; extendedCache?: boolean
}

export class AcpLiveTopics {
  private readonly topics = new Map<string, Topic>()
  private closed = false
  hasReference(employeeId: string, conversationId: string, ref: string) {
    const topic = this.topics.get(JSON.stringify([employeeId, conversationId]))
    if (!topic || topic.turn || topic.controller.signal.aborted ||
      topic.session?.resumeRef !== ref || !topic.session.connected) return false
    // The next turn is being prepared. Do not expire the Codex process between
    // authorizing its live-only reference and handing the prompt to Mastra.
    topic.idle?.refresh()
    return true
  }

  async use<T>(request: Request, turn: Turn, run: (session: EmployeeAcp) => Promise<T>) {
    if (this.closed) throw new Error('ACP 员工引擎已关闭')
    const { signal, launch } = turn.services
    signal.throwIfAborted()
    const { employeeId, conversationId, runtime, signature, options, input, retain } = request
    const key = input.ephemeral ? crypto.randomUUID() : JSON.stringify([employeeId, conversationId])
    const previous = this.topics.get(key)
    if (previous?.turn) throw new Error('ACP 原话题仍有活动运行')
    const reuse = previous && input.resumeRef && previous.session?.resumeRef === input.resumeRef &&
      previous.runtime === runtime && previous.signature === signature && !previous.controller.signal.aborted &&
      previous.session.connected
    const idleMs = (request.extendedCache ? 60 : 15) * 60_000
    const topic: Topic = reuse ? previous : { employeeId, conversationId, runtime, signature, controller: new AbortController() }
    clearTimeout(topic.idle)
    topic.idle = undefined
    const releaseIdle = () => {
      if (this.topics.get(key) === topic && !topic.turn && !topic.closing) {
        void this.release(key, topic).catch(error => console.warn('ACP 空闲连接回收失败', error))
      }
    }
    this.topics.set(key, topic)
    topic.turn = turn
    const active = () => {
      topic.controller.signal.throwIfAborted()
      if (!topic.turn) throw new Error('ACP 话题当前没有活动运行')
      topic.turn.services.signal.throwIfAborted()
      return topic.turn.services
    }
    const onAbort = () => topic.controller.abort(signal.reason)
    signal.addEventListener('abort', onAbort, { once: true })
    let completed = false
    try {
      if (previous && !reuse) await this.release(key, previous)
      topic.controller.signal.throwIfAborted()
      topic.session ??= await openAcpSession({
        launch, signal: topic.controller.signal, emit: event => active().emit(event),
        tool: async (...args) => active().tool(...args), action: async request => active().action(request),
      }, options, input, releaseIdle)
      topic.controller.signal.throwIfAborted()
      const answer = await run(topic.session)
      await topic.session.finishTurn()
      topic.controller.signal.throwIfAborted()
      completed = true
      return answer
    } catch (error) {
      turn.abort(error)
      throw error
    } finally {
      signal.removeEventListener('abort', onAbort)
      topic.turn = undefined
      if (!completed || !retain || !topic.session?.resumeRef || !topic.session.connected || topic.controller.signal.aborted) await this.release(key, topic)
      else {
        topic.idle = setTimeout(releaseIdle, idleMs).unref()
        this.topics.delete(key)
        this.topics.set(key, topic)
        const idle = [...this.topics].filter(([, t]) => t.runtime === runtime && !t.turn && !t.closing)
        await Promise.allSettled(idle.slice(0, -4).map(([id, entry]) => this.release(id, entry)))
      }
    }
  }
  private async release(key: string, topic: Topic) {
    clearTimeout(topic.idle)
    topic.controller.abort(new Error('ACP 话题已关闭'))
    topic.turn?.abort(topic.controller.signal.reason)
    try { if (topic.session) await (topic.closing ??= topic.session.closeSession()) }
    finally { if (this.topics.get(key) === topic) this.topics.delete(key) }
  }
  private async closeMatching(matches: (topic: Topic) => boolean) {
    await Promise.all([...this.topics].map(([key, topic]) => matches(topic) && this.release(key, topic)))
  }
  closeConversation(id: string) { return this.closeMatching(topic => topic.conversationId === id) }
  closeEmployee(id: string, conversationId?: string) {
    return this.closeMatching(topic => topic.employeeId === id && (!conversationId || topic.conversationId === conversationId))
  }
  close() { this.closed = true; return this.closeMatching(() => true) }
}
