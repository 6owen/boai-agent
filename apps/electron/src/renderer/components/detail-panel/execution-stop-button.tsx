/*
 * [INPUT]: 原Run/occurrence身份、现有取消协议及页面活跃状态。
 * [OUTPUT]: 停止本次执行；定时任务沿原occurrence取消，不停用计划；防连点、失败沿Sonner。
 * [POS]: 输入框、回复步骤和执行详情共用停止入口；群聊可停止整个会话。
 * [PROTOCOL]: 变化同步Header与所属.folder.md。
 */
import { createContext, useContext, useRef, useState, type ReactNode } from 'react'
import { notify as toast } from '@boai/ui/sonner'
import type { AgentRun } from '@boai/shared/domain'
import type { DesktopApi } from '@boai/shared/ipc'
import { isNativeBackend } from '@boai/shared/domain/backends'
import { errorText } from '@/components/common'
import { Square } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

// The host owns execution status. These locks only cover the IPC round trip.
function useStopRequests() {
  const locks = useRef(new Set<string>())
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set())
  const submit = async (roomKey: string, key: string, request: () => Promise<unknown>) => {
    if (locks.current.has(roomKey) || locks.current.has(key)) return
    locks.current.add(key)
    setPending(new Set(locks.current))
    try { await request() } catch (error) { toast.error(errorText(error)) }
    finally { locks.current.delete(key); setPending(new Set(locks.current)) }
  }
  return { pending, submit }
}
const StopRequests = createContext<ReturnType<typeof useStopRequests> | null>(null)

export function ChatStopScope({ children }: { children: ReactNode }) {
  const requests = useStopRequests()
  return <StopRequests value={requests}>{children}</StopRequests>
}

type StopTarget = { run: AgentRun; conversationId?: never } | { conversationId: string; run?: never }
type Props = StopTarget & { api: DesktopApi; active: boolean; compact?: boolean; composerLabel?: string }

export function ExecutionStopButton(props: Props) {
  const scope = useContext(StopRequests)
  if (props.run && !['queued', 'running', 'waiting_approval'].includes(props.run.status)) return null
  return scope ? <StopAction {...props} /> : <ChatStopScope><StopAction {...props} /></ChatStopScope>
}

function StopAction(props: Props) {
  const { api, run, active, compact = false, composerLabel } = props
  const conversationId = props.run ? props.run.conversationId : props.conversationId
  const { pending, submit } = useContext(StopRequests)!
  const roomKey = JSON.stringify([conversationId])
  const key = run ? JSON.stringify([conversationId, run.id]) : roomKey
  const stopping = pending.has(roomKey) || pending.has(key) || Boolean(run?.cancellation)
  const stop = () => {
    if (!active || stopping) return
    void submit(roomKey, key, () => {
      if (!run) return api.request('cancelRun', { conversationId })
      if (run.origin?.kind === 'automation') return api.request('stopAutomation', { id: run.origin.occurrenceId })
      const input = { conversationId: run.conversationId, runId: run.id }
      if (run.backend?.kind === 'acp-local') return api.request('cancelRun', input)
      if (isNativeBackend(run.backend) && run.status !== 'queued') return api.request('stopNativeExecution', input)
      return api.request('cancelRunExecution', input)
    })
  }
  const label = composerLabel ?? '停止本次执行'
  return <Tooltip><TooltipTrigger render={<Button type="button" variant={composerLabel ? 'default' : 'ghost'} size={composerLabel ? 'icon-sm' : compact ? 'icon-xs' : 'sm'} round={Boolean(composerLabel)} disabled={!active || stopping} aria-label={label} aria-busy={stopping} onClick={stop} />}>
    <Square />{!compact && !composerLabel && label}
  </TooltipTrigger><TooltipContent>{stopping ? '正在停止…' : label}</TooltipContent></Tooltip>
}
