/*
 * [INPUT]: 已保存的任务、当前执行范围和手动运行请求。
 * [OUTPUT]: 立即运行只发一次，回执不明沿用同一请求。只有开关可以确认后续定时。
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
type RunInput = Methods['runAutomation']['input']

function ReviewDialog({ name, review, busy, confirmLabel, onClose, onConfirm }: {
  name: string; review: AutomationReview; busy: boolean; confirmLabel: string; onClose(): void; onConfirm(): void
}) {
  const permission = review.permission ? executionPermissionLabels[review.permission] : '沿用员工权限'
  const resources = [review.skills && `${review.skills} 项技能`, review.sources && `${review.sources} 个数据源`,
    review.knowledge && `${review.knowledge} 项知识资料`, review.directories && `${review.directories} 个授权目录`].filter(Boolean)
  return <AlertDialog open onOpenChange={open => { if (!open && !busy) onClose() }}>
    <AlertDialogContent className="max-h-[90vh] overflow-auto" style={{ maxWidth: 'min(420px, 94vw)' }}>
      <AlertDialogHeader>
        <AlertDialogTitle className="min-w-0 break-all">核对“{name}”的执行设置</AlertDialogTitle>
        <AlertDialogDescription>{review.legacy ? '旧任务没有保留授权明细，请核对当前设置。' : '员工的执行设置已变化，请核对后再继续。'}</AlertDialogDescription>
      </AlertDialogHeader>
      <div className="min-w-0 space-y-1 break-words text-sm">
        <p>{review.employee} · {permission}</p>
        <p>{review.connection} · {review.model}</p>
        {resources.length > 0 && <p className="text-muted-foreground">{resources.join(' · ')}</p>}
      </div>
      <AlertDialogFooter>
        <Button variant="secondary" disabled={busy} onClick={onClose}>取消</Button>
        <Button disabled={busy} onClick={onConfirm}>{confirmLabel}</Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
}

export function ScheduleEnabledSwitch({ api, definition, active, busy: disabled }: Props) {
  const { busy, run } = useMutation()
  const [review, setReview] = useState<AutomationReview>()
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
    {active && review && <ReviewDialog name={definition.name} review={review} busy={busy} confirmLabel="确认并启用"
      onClose={() => setReview(undefined)} onConfirm={() => void run(async () => {
        try {
          await api.request('resumeAutomation', { id, expectedRevision: revision, approval: review.approval })
          toast.success('已启用定时任务')
        } finally { setReview(undefined) }
      })} />}
  </div>
}

export function AutomationRunActions({ api, definition, active, busy }: Props) {
  const { busy: submitting, run } = useMutation()
  const [review, setReview] = useState<{ settings: AutomationReview; input: RunInput }>()
  const pending = useRef<RunInput | undefined>(undefined)
  const start = (confirmed?: RunInput) => void run(async () => {
    const { id, revision } = definition
    let input = pending.current ?? confirmed
    if (!input) {
      const requestId = crypto.randomUUID()
      const changed = await api.request('reviewAutomation', { id, revision, requestId })
      input = { id, expectedRevision: revision, requestId }
      if (changed) {
        if (!changed.onceApproval) throw new Error('本次运行确认已失效，请重试')
        setReview({ settings: changed, input: { ...input, approval: changed.onceApproval } })
        return
      }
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
    {active && review && <ReviewDialog name={definition.name} review={review.settings} busy={submitting} confirmLabel="仅运行这次"
      onClose={() => setReview(undefined)} onConfirm={() => { setReview(undefined); start(review.input) }} />}
  </>
}
