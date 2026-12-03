/*
 * [INPUT]: One Claude chat run, scoped change notifications and revision-paged public evidence.
 * [OUTPUT]: Ordered public steps and the last inline text while a larger revision is fetched.
 * [POS]: Renderer subscription for the Claude message and its expandable process summary.
 */
import { useEffect, useRef, useState } from 'react'
import type { AgentRun } from '@boai/shared/domain'
import type { ExecutionEvidence } from '@boai/shared/domain/execution'
import type { DesktopApi } from '@boai/shared/ipc'
import { errorText } from '@/components/common'

export function useClaudeReplyEvidence(api: DesktopApi, run: AgentRun, active: boolean) {
  const root = useRef<HTMLDivElement>(null)
  const refresh = useRef<() => void>(() => {})
  const source = useRef<{ api: DesktopApi; runId: string; cursor?: number; byId: Map<string, ExecutionEvidence> } | null>(null)
  const [result, setResult] = useState<{ runId: string; events: ExecutionEvidence[]; error: string }>({ runId: run.id, events: [], error: '' })
  const live = ['queued', 'running', 'waiting_approval'].includes(run.status)
  const enabled = active && !(run.status === 'completed' && run.hasPublicExecutionSteps === false)
  useEffect(() => {
    if (!enabled) return
    let disposed = false, reading = false, pending = false, visible = false
    if (source.current?.api !== api || source.current.runId !== run.id) source.current = { api, runId: run.id, byId: new Map() }
    const snapshot = source.current
    let timer: ReturnType<typeof setTimeout> | undefined
    const { byId } = snapshot
    const load = async () => {
      if (disposed || !visible) return
      if (reading) { pending = true; return }
      reading = true
      try {
        let afterRevision = snapshot.cursor
        const first = afterRevision === undefined
        const updates: ExecutionEvidence[] = []
        for (;;) {
          const page = await api.request('listExecutionEvidence', { conversationId: run.conversationId, runId: run.id, projection: 'chat', afterRevision })
          if (disposed) return
          updates.push(...page.items)
          if (page.next === undefined) { snapshot.cursor = page.revision; break }
          if (page.next <= (afterRevision ?? 0)) throw new Error('执行步骤分页没有前进')
          afterRevision = page.next
        }
        for (const event of updates) {
          // Long chat blocks move to paged storage. Keep the last visible prefix for this same block
          // so both its bubble and a concurrently published final reply can still identify it.
          const previous = byId.get(event.id)
          if (event.deferred && event.eventType === 'agent.text.block' && previous?.eventType === event.eventType) {
            const text = (previous.payload as { text?: string } | null)?.text
            const payload = event.payload as { text?: string } | null
            if (text && !payload?.text) {
              byId.set(event.id, { ...event, payload: { ...payload, text } })
              continue
            }
          }
          byId.set(event.id, event)
        }
        if (updates.length || first) setResult({ runId: run.id, events: [...byId.values()].sort((a, b) => a.sequence - b.sequence), error: '' })
        else setResult(previous => previous.error ? { ...previous, error: '' } : previous)
      } catch (cause) {
        if (!disposed) setResult(previous => ({ runId: run.id, events: previous.runId === run.id ? previous.events : [], error: errorText(cause) }))
      } finally {
        reading = false
        if (!disposed && pending) { pending = false; void load() }
      }
    }
    refresh.current = () => { void load() }
    const start = () => { visible = true; void load() }
    const viewport = root.current?.closest('.messages')
    let observer: IntersectionObserver | undefined
    if (live || snapshot.cursor !== undefined || !viewport || !root.current || typeof IntersectionObserver === 'undefined') start()
    else {
      observer = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) { observer?.disconnect(); start() }
      }, { root: viewport, rootMargin: '80px 0px' })
      observer.observe(root.current)
    }
    const unsubscribe = live ? api.subscribe(event => {
      if (event.type === 'conversation:cleared' || event.type === 'conversation:deleted') {
        if (event.conversationId === run.conversationId) {
          disposed = true
          source.current = null
          setResult({ runId: run.id, events: [], error: '' })
        }
      } else if (event.type === 'changed' && event.conversationId === run.conversationId && !timer) {
        timer = setTimeout(() => { timer = undefined; void load() }, 100)
      }
    }) : undefined
    return () => { disposed = true; refresh.current = () => {}; clearTimeout(timer); observer?.disconnect(); unsubscribe?.() }
  }, [api, enabled, live, run.id, run.conversationId])
  // Keep already rendered blocks during the handoff to the saved reply. A plain completed run needs no new reads.
  const current = active && result.runId === run.id
  return { root, events: current ? result.events : [], error: current && enabled ? result.error : '', retry: () => refresh.current() }
}
