/*
 * [INPUT]: 已保存的任务、当前执行范围和手动运行请求。
 * [OUTPUT]: 有变化才核对，单次确认只发本条指令，后续定时单独确认。回执不明沿用同一请求。
 * [POS]: 定时任务标题栏的开关与立即运行，聊天定位归执行记录。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { useRef, useState } from 'react'
import type { AutomationDefinition, AutomationReview } from '@boai/shared/domain/automations'
import { executionPermissionLabels } from '@boai/shared/domain/execution'
import type { DesktopApi, Methods } from '@boai/shared/ipc'
import { notify as toast } from '@boai/ui/sonner'
import { useMutation } from '@/components/common'
import { LoaderCircle, Play } from '@/components/icons'
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

type Props = { api: DesktopApi; definition: AutomationDefinition; active: boolean; busy?: boolean }
type Review = AutomationReview & { requestId?: string }

function ReviewDialog({ api, definition, review, onClose, onRun }: Pick<Props, 'api' | 'definition'> & {
  review: Review; onClose(): void; onRun?(input: Methods['runAutomation']['input']): void
}) {
  const { busy, run } = useMutation()
  const renew = !onRun || (definition.enabled && definition.frequency !== 'manual' && !definition.onceConsumedAt)
  const { requestId, onceApproval } = review
  const permission = review.permission ? executionPermissionLabels[review.permission] : '沿用员工权限'
  const resources = [review.skills && `${review.skills} 项技能`, review.sources && `${review.sources} 个数据源`,
    review.knowledge && `${review.knowledge} 项知识资料`, review.directories && `${review.directories} 个授权目录`].filter(Boolean)
  return <AlertDialog open onOpenChange={open => { if (!open && !busy) onClose() }}>
    <AlertDialogContent className="max-h-[90vh] overflow-auto" style={{ maxWidth: 'min(420px, 94vw)' }}>
      <AlertDialogHeader>
        <AlertDialogTitle className="min-w-0 break-all">核对“{definition.name}”的执行设置</AlertDialogTitle>
        <AlertDialogDescription>{review.legacy ? '旧任务没有保留授权明细，请核对当前设置。' : '员工的执行设置已变化，请核对后再继续。'}</AlertDialogDescription>
      </AlertDialogHeader>
      <div className="min-w-0 space-y-1 break-words text-sm">
        <p>{review.employee} · {permission}</p>
        <p>{review.connection} · {review.model}</p>
        {resources.length > 0 && <p className="text-muted-foreground">{resources.join(' · ')}</p>}
      </div>
      <AlertDialogFooter>
        <Button variant="secondary" disabled={busy} onClick={onClose}>取消</Button>
        {renew && <Button variant={onRun ? 'secondary' : 'default'} disabled={busy} onClick={() => void run(async () => {
          try {
            await api.request('resumeAutomation', { id: definition.id, expectedRevision: definition.revision, approval: review.approval })
            toast.success(definition.enabled ? '已更新后续定时授权' : '已启用定时任务')
          } finally { onClose() }
        })}>{definition.enabled ? '确认后续定时' : '确认并启用'}</Button>}
        {onRun && requestId && onceApproval && <Button disabled={busy} onClick={() => {
          onClose()
          onRun({ id: definition.id, expectedRevision: definition.revision, requestId, approval: onceApproval })
        }}>仅运行这次</Button>}
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
}

export function ScheduleEnabledSwitch({ api, definition, active, busy: disabled }: Props) {
  const { busy, run } = useMutation()
  const [review, setReview] = useState<Review>()
  const { id, enabled, revision } = definition
  return <div className="mx-3 flex items-center">
    <Tooltip>
      <TooltipTrigger delay={500} render={<Switch aria-label="启用定时任务" checked={enabled} disabled={!active || disabled || busy} aria-busy={busy}
        onCheckedChange={checked => void run(async () => {
          if (!checked) return api.request('pauseAutomation', { id })
          const changed = await api.request('reviewAutomation', { id, revision })
          if (changed) setReview(changed)
          else await api.request('resumeAutomation', { id, expectedRevision: revision })
        })} />} />
      <TooltipContent>{enabled ? '暂停定时任务' : '启用定时任务'}</TooltipContent>
    </Tooltip>
    {active && review && <ReviewDialog api={api} definition={definition} review={review} onClose={() => setReview(undefined)} />}
  </div>
}

export function AutomationRunActions({ api, definition, active, busy }: Props) {
  const { busy: submitting, run } = useMutation()
  const [review, setReview] = useState<Review>()
  const pending = useRef<Methods['runAutomation']['input'] | undefined>(undefined)
  const start = (confirmed?: Methods['runAutomation']['input']) => void run(async () => {
    const { id, revision } = definition
    let input = pending.current ?? confirmed
    if (!input) {
      const requestId = crypto.randomUUID()
      const changed = await api.request('reviewAutomation', { id, revision, requestId })
      if (changed) { setReview({ ...changed, requestId }); return }
      input = { id, expectedRevision: revision, requestId }
    }
    pending.current = input
    const receipt = await api.request('runAutomation', input)
    pending.current = undefined
    if (receipt.status === 'skipped' || receipt.status === 'failed') throw new Error(receipt.reason ?? '定时指令未能发送')
  })
  return <>
    <Button variant="default" className="ml-2 whitespace-nowrap" disabled={!active || busy || submitting} aria-busy={submitting}
      aria-label={submitting ? '正在提交…' : undefined} title={!submitting && pending.current ? '核对本次运行' : undefined} onClick={() => start()}>
      {submitting ? <LoaderCircle className="animate-spin" /> : <Play />}立即运行
    </Button>
    {active && review && <ReviewDialog api={api} definition={definition} review={review} onClose={() => setReview(undefined)} onRun={start} />}
  </>
}
