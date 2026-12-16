/*
 * [INPUT]: Trusted desktop update API and authoritative update events.
 * [OUTPUT]: Version and update actions share one settings row with optional download progress and release notes.
 * [POS]: Update row in desktop settings; errors use Sonner.
 * [PROTOCOL]: Update Header and .folder.md when changed.
 */
import { useEffect, useState } from 'react'
import type { DesktopApi } from '@boai/shared/ipc'
import { showErrorToast, errorText } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { SettingsHelp, SettingsRow } from './settings-layout'
import { getSettingsQuery, useSettingsQuery } from '@/stores/settings-query'

export function AppUpdatesRow({ api, active }: { api: DesktopApi; active: boolean }) {
  const query = getSettingsQuery(api, 'app-updates', {
    read: () => api.updates!.snapshot(), staleTime: 60_000, refreshOnFocus: true,
    merge: (previous, next) => previous && previous.revision > next.revision ? previous : next,
    onEvent: (event, current) => { if (event.type === 'app:update') current.accept(event.state) },
  })
  const { data: state } = useSettingsQuery(query, active && !!api.updates)
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (active && state?.error) showErrorToast(state.error) }, [active, state?.error])
  if (!api.updates) return null
  const phase = state?.phase
  const working = busy || !state || ['checking', 'downloading', 'preparing', 'installing'].includes(phase!)
  async function act() {
    if (busy || !api.updates || !state) return
    setBusy(true)
    try {
      if (state.phase === 'ready' && state.availableVersion) await api.updates.install(state.availableVersion)
      else query.accept(await api.updates.check())
    } catch (error) { showErrorToast(errorText(error)) }
    finally { setBusy(false) }
  }
  return <div role="region" aria-label="应用更新" className="py-1">
    <SettingsRow className="flex-wrap">
      <div className="min-w-0">
        <div className="flex items-center gap-1 font-medium">应用更新<SettingsHelp label="应用更新说明">
          {state?.disabledReason ?? '后台下载更新，正常退出应用时安装。关闭窗口后仍在后台运行时，不会安装或中断员工任务。'}
          {state?.fallback && <p>此次更新使用完整安装包。</p>}
        </SettingsHelp></div>
        {state && <div className="flex flex-wrap gap-x-3 text-ui-secondary text-muted-foreground">
          <span className="tabular-nums"><span>当前版本</span> v{state.currentVersion}</span>
          {state.availableVersion && <span>新版本 v{state.availableVersion}</span>}
        </div>}
      </div>
      <Button className="ml-auto" size="sm" variant="secondary" disabled={!active || working || phase === 'disabled'} onClick={() => void act()}>
        {phase === 'ready' || phase === 'installing' ? '重启并更新' : '检查更新'}
      </Button>
    </SettingsRow>
    {(phase === 'downloading' || phase === 'preparing') && <Progress className="mb-2" aria-label={phase === 'preparing' ? '正在准备更新' : '正在下载更新'} value={state?.progress ?? null} />}
    {state?.releaseNotes && <details className="pb-2 text-ui-secondary">
      <summary className="cursor-pointer">更新说明</summary>
      <p className="mt-2 break-words whitespace-pre-wrap text-muted-foreground">{state.releaseNotes}</p>
    </details>}
  </div>
}
