/*
 * [INPUT]: Verified CLI update offer and current download/configuration state.
 * [OUTPUT]: A single dismissible Sonner card for the lifetime of an update offer.
 * [POS]: Desktop notification presentation.
 */
import { notify as toast } from '@boai/ui/sonner'
import type { AgentUpdate } from '@boai/shared/ipc/notifications'
import { AgentBrandIcon } from '@/pages/settings/local-agent-visuals'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import './agent-update-toast.css'

export const agentToastId = (item: AgentUpdate) => `agent:${item.profileId}:${item.latestVersion}`
export const isUpdating = (item: AgentUpdate) => item.phase === 'installing' || item.phase === 'verifying'

export function showAgentUpdateToast(item: AgentUpdate, busy: boolean, install: () => void, onDismiss: () => void, done = false) {
  const running = isUpdating(item) && !done
  const failed = item.phase === 'failed' && !done
  const configuring = item.phase === 'verifying' && !done
  const percent = configuring ? undefined : item.downloadPercent
  const version = `v${item.currentVersion} → v${item.latestVersion}`
  const title = done ? `${item.name} 已更新` : running ? `正在更新 ${item.name}` : failed ? `${item.name} 更新失败` : `${item.name} 有可用更新`
  toast.message(title, {
    id: agentToastId(item), className: 'agent-update-toast', duration: done ? 4000 : Infinity, onDismiss,
    icon: <AgentBrandIcon name={item.provider ?? item.name} />,
    description: <div className="agent-update-body">
      <span>{configuring ? '配置中' : version}</span>
      {failed && item.error && <span>{item.error}</span>}
      {running && <div className="agent-update-progress">
        <Progress value={percent ?? null} aria-label={configuring ? '配置中' : '下载 CLI 软件包'} />
        {percent !== undefined && <span aria-hidden="true">{percent}%</span>}
      </div>}
      {!running && !done && <Button size="sm" className="agent-update-action" disabled={busy} onClick={install}>{failed ? '重试' : '更新'}</Button>}
    </div>,
  })
}
