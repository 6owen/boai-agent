/** One background maintenance operation per employee topic. New input takes priority. */
export class IdleCompaction {
  constructor(private readonly enabled: () => Promise<boolean> = async () => true) {}
  private readonly topics = new Map<string, { employee: string; topic: string; timer: NodeJS.Timeout; controller: AbortController; task?: Promise<void> }>()
  async cancel(employee?: string, topic?: string) {
    const tasks: Promise<void>[] = []
    for (const [id, item] of this.topics) {
      if ((employee && item.employee !== employee) || (topic && item.topic !== topic)) continue
      clearTimeout(item.timer)
      item.controller.abort()
      if (item.task) tasks.push(item.task)
      else this.topics.delete(id)
    }
    await Promise.all(tasks)
  }
  schedule(employee: string, topic: string, usedTokens: number, run: (signal: AbortSignal) => Promise<void>) {
    if (!Number.isFinite(usedTokens) || usedTokens < 100_000) return
    const id = JSON.stringify([employee, topic])
    if (this.topics.has(id)) return
    const delay = 54 * 60_000, due = Date.now() + delay
    const controller = new AbortController()
    const timer = setTimeout(() => {
      const item = this.topics.get(id)
      if (!item || item.controller !== controller) return
      if (Date.now() > due + 60_000) { this.topics.delete(id); return }
      item.task = Promise.resolve().then(async () => {
        if (!controller.signal.aborted && await this.enabled() && !controller.signal.aborted) await run(AbortSignal.any([controller.signal, AbortSignal.timeout(120_000)]))
      }).catch(() => {
        // Maintenance is best-effort. The next user turn retains its own delivery and error handling.
      }).finally(() => { if (this.topics.get(id) === item) this.topics.delete(id) })
    }, delay)
    timer.unref()
    this.topics.set(id, { employee, topic, timer, controller })
  }
}
