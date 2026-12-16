/*
 * [INPUT]: Desktop-only CLI installation status and native directory selection operations.
 * [OUTPUT]: Per-API installation cache survives page changes; short freshness/focus reads retain visible data, revision-checked writes and unknown-result reconciliation remain.
 * [POS]: CLI status and right-aligned actions share a settings row. Errors use global Sonner.
 * [PROTOCOL]: Changes update Header and .folder.md.
 */
import { useEffect, useRef, useState } from 'react'
import type { DesktopApi } from '@boai/shared/ipc'
import type { CliInstallation } from '@boai/shared/ipc/cli-installation'
import { showErrorToast, errorText } from '@/components/common'
import { Button } from '@/components/ui/button'
import { RefreshCw } from '@/components/icons'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { SettingsHelp, SettingsRow } from './settings-layout'
import { getSettingsQuery, useSettingsQuery } from '@/stores/settings-query'

const labels: Record<CliInstallation['state'], string> = { 'not-installed': '未安装', installed: '已安装', 'update-available': '可更新到当前应用', conflict: '安装项已被外部修改' }
export function CliInstallationRow({ api, active }: { api: DesktopApi; active: boolean }) {
  const query = getSettingsQuery<CliInstallation>(api, 'cli-installation', {
    read: () => api.request('getCliInstallation', undefined), staleTime: 15_000, refreshOnFocus: true,
  })
  const { data: status, loading, error } = useSettingsQuery(query, active)
  const [busy, setBusy] = useState(false)
  const confirmed = !!status && !loading && !error
  const generation = useRef(0), pending = useRef(false)
  useEffect(() => {
    generation.current++
    return () => { generation.current++ }
  }, [api, active])
  async function act(kind: 'refresh' | 'install' | 'uninstall') {
    if (pending.current || !active || kind !== 'refresh' && (!confirmed || !status)) return
    pending.current = true; setBusy(true)
    const ticket = ++generation.current
    try {
      if (kind === 'refresh') await query.refresh()
      else {
        const value = kind === 'install' ? await api.request('installCli', { expectedRevision: status!.revision }) : await api.request('uninstallCli', { expectedRevision: status!.revision })
        if (value) query.accept(value)
      }
    } catch (error) {
      if (ticket === generation.current) showErrorToast(errorText(error))
      // Reconcile a potentially committed write without replaying it.
      await query.refresh()
    } finally { pending.current = false; setBusy(false) }
  }
  return <div role="region" aria-label="命令行工具" className="py-1">
    <SettingsRow className="flex-wrap">
      <div className="min-w-0">
        <div className="flex items-center gap-1 font-medium">命令行工具<SettingsHelp label="命令行工具说明">
          <p>在终端通过 boai 使用当前应用的员工、会话和任务。安装到 PATH 目录后可直接运行，也可使用命令的完整路径。</p>
          <p>应用在原位置升级后，命令会使用新版本。</p>
          {status && <p>{status.connection.state === 'connected' ? `已连接当前工作空间 · 服务 ${status.connection.version}` : '当前工作空间服务暂不可用'}</p>}
          {status?.commandPath && <p>命令位置：{status.commandPath}</p>}
          {status && !status.supported && <p>当前仅支持在 macOS 安装命令行工具。</p>}
        </SettingsHelp></div>
        {status && <div role="status" className="text-ui-secondary text-muted-foreground">{labels[status.state]} · CLI {status.installedVersion ?? status.version}</div>}
      </div>
      <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
        <Tooltip>
          <TooltipTrigger delay={500} render={<Button variant="ghost" size="icon-sm" aria-label="刷新状态" disabled={!active || busy || loading} onClick={() => void act('refresh')} />}>
            <RefreshCw className={loading ? 'spinner' : undefined} />
          </TooltipTrigger>
          <TooltipContent>刷新命令行工具状态</TooltipContent>
        </Tooltip>
        {status?.canUninstall && <Button size="sm" variant={status.state === 'installed' ? 'secondary' : 'ghost'} disabled={!active || busy || !confirmed} onClick={() => void act('uninstall')}>卸载命令行工具</Button>}
        {status?.state !== 'installed' && <Button size="sm" variant="secondary" disabled={!active || busy || !confirmed || !status?.supported || status.state === 'conflict'} onClick={() => void act('install')}>
          {status?.state === 'update-available' ? '更新命令行工具' : '安装命令行工具'}
        </Button>}
      </div>
    </SettingsRow>
  </div>
}
