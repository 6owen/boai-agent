/*
 * [INPUT]: Typed host notices, CLI update snapshots and shell navigation.
 * [OUTPUT]: Global Sonner delivery and in-place Agent upgrade actions from startup and settings.
 * [POS]: Application-wide notification and Agent update controls.
 * [PROTOCOL]: Update Header and .folder.md when changed.
 */
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { notify as toast } from '@boai/ui/sonner'
import type { DesktopApi } from '@boai/shared/ipc'
import type { AgentUpdate, NotificationSnapshot, NotificationTarget } from '@boai/shared/ipc/notifications'
import { errorText, showErrorToast } from '@/components/common'
import { Download, LoaderCircle } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { agentToastId, isUpdating, showAgentUpdateToast } from './agent-update-toast'

type UpdateControls = { state?: NotificationSnapshot; update(item: AgentUpdate): void; offer(item: AgentUpdate): void }
const NotificationContext = createContext<UpdateControls | null>(null)
export const useDesktopNotifications = () => useContext(NotificationContext)
const isBusy = (state?: NotificationSnapshot) => !!(state?.checking || state?.agentUpdates.some(isUpdating))

export function DesktopNotificationProvider({ api, children, onOpen }: { api: Pick<DesktopApi, 'subscribe' | 'notifications'>; children: ReactNode; onOpen(target: NotificationTarget): void }) {
  const [state, setState] = useState<NotificationSnapshot>()
  const latest = useRef<NotificationSnapshot>(undefined)
  const visible = useRef(new Map<string, AgentUpdate>())
  const submitting = useRef(false)
  const delivered = useRef(new Set<string>())
  const open = useRef(onOpen)
  open.current = onOpen
  const actions = api.notifications

  const controls = useMemo(() => {
    function offer(item: AgentUpdate) {
      if (!item.latestVersion || item.blocked) return
      const id = agentToastId(item)
      visible.current.set(id, item)
      showAgentUpdateToast(item, isBusy(latest.current), () => update(item), () => { visible.current.delete(id) })
    }
    function update(item: AgentUpdate) {
      if (!actions || !item.latestVersion || item.blocked || submitting.current || isBusy(latest.current)) return
      submitting.current = true
      offer({ ...item, phase: 'installing', downloadPercent: undefined, error: undefined })
      void actions.installAgentUpdate({ profileId: item.profileId, profileRevision: item.profileRevision, version: item.latestVersion })
        .catch(error => {
          const card = visible.current.get(agentToastId(item))
          if (card && card.phase !== 'failed') offer({ ...item, phase: 'failed', error: errorText(error) })
        }).finally(() => { submitting.current = false })
    }
    return { offer, update }
  }, [actions])

  useEffect(() => {
    if (!actions) return
    let active = true
    let revision = -1
    const report = (error: unknown) => { if (active) showErrorToast(errorText(error)) }
    const accept = (next: NotificationSnapshot) => {
      if (!active || revision >= next.revision) return
      const first = revision === -1
      const wasBusy = isBusy(latest.current)
      revision = next.revision
      latest.current = next
      setState(next)
      for (const [id, previous] of visible.current) {
        const current = next.agentUpdates.find(item => item.profileId === previous.profileId)
        if (current && agentToastId(current) === id && !current.blocked && current.profileRevision === previous.profileRevision) {
          if (current.phase !== previous.phase || current.downloadPercent !== previous.downloadPercent || isBusy(next) !== wasBusy) controls.offer(current)
        } else {
          visible.current.delete(id)
          if (current?.currentVersion === previous.latestVersion && isUpdating(previous)) {
            showAgentUpdateToast(previous, false, () => {}, () => {}, true)
          } else toast.dismiss(id)
        }
      }
      if (first) for (const item of next.agentUpdates.filter(isUpdating)) controls.offer(item)
      const liveIds = new Set(next.items.map(item => item.id))
      for (const id of delivered.current) {
        if (liveIds.has(id)) continue
        delivered.current.delete(id)
        if (!id.startsWith('agent:')) toast.dismiss(id)
      }
      const pending = new Set(next.pendingIds)
      const presented: string[] = []
      for (const item of [...next.items].reverse()) {
        if (!pending.has(item.id) || delivered.current.has(item.id)) continue
        delivered.current.add(item.id)
        presented.push(item.id)
        if (item.target.kind === 'agent-update') {
          const offer = next.agentUpdates.find(update => agentToastId(update) === item.id)
          if (offer) controls.offer(offer)
        } else {
          toast[item.level ?? 'info'](item.title, {
            id: item.id,
            ...(item.detail ? { description: item.detail } : {}),
            action: { label: '查看', onClick: () => open.current(item.target) },
          })
        }
      }
      if (presented.length) void actions.read(presented).catch(report)
    }
    const unsubscribe = api.subscribe(event => { if (event.type === 'notifications:changed') accept(event.state) })
    void actions.snapshot().then(accept, report)
    return () => { active = false; unsubscribe() }
  }, [api, actions, controls])
  if (!actions) return children
  return <NotificationContext.Provider value={{ state, ...controls }}>{children}</NotificationContext.Provider>
}

export function AgentUpdateButton({ item }: { item: AgentUpdate }) {
  const controls = useDesktopNotifications()
  if (!controls || !item.latestVersion || item.blocked) return null
  const running = isUpdating(item)
  const action = running ? (item.phase === 'verifying' ? '配置中' : '下载中') : item.phase === 'failed' ? '重试' : '更新'
  return <Button variant="secondary" size="sm" disabled={isBusy(controls.state)} aria-busy={running} aria-label={`${action} ${item.name}`} onClick={() => controls.update(item)}>
    {running ? <LoaderCircle className="spinner" /> : <Download />}{action}
  </Button>
}
