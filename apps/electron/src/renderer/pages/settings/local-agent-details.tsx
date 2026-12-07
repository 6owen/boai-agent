/*
 * [INPUT]: 已保存的启动配置、实际程序状态、绑定员工与桌面更新通知。
 * [OUTPUT]: 单个本机 Agent 的运行时、登录来源、员工和可用的模型目录。
 * [POS]: 本机 Agent 设置详情。
 */
import { useEffect, useState } from 'react'
import type { DigitalAgent, LaunchProfile, LaunchProfileStatus } from '@boai/shared/domain'
import type { NativeAgentInfo } from '@boai/shared/domain/execution'
import type { DesktopApi } from '@boai/shared/ipc'
import type { AgentUpdate } from '@boai/shared/ipc/notifications'
import { errorText, showErrorToast, useMutation } from '@/components/common'
import { ArrowLeft, Pencil } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Popconfirm } from '@/components/ui/popconfirm'
import { AgentUpdateButton } from '@/components/app-shell/notification-center'
import { AgentBrandIcon } from './local-agent-visuals'
import { SettingsCard, SettingsLayout, SettingsRow, SettingsSection } from './settings-layout'

export function LocalAgentDetails({ api, profile, employees, update, busy, onBack, onEdit, onTest, onDelete }: {
  api: DesktopApi; profile: LaunchProfile; employees: DigitalAgent[]; update?: AgentUpdate; busy: boolean
  onBack(): void; onEdit(): void; onTest(): void; onDelete(): void
}) {
  const [status, setStatus] = useState<LaunchProfileStatus>()
  const [models, setModels] = useState<NativeAgentInfo['models']>()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const catalog = useMutation()
  useEffect(() => {
    let current = true
    void api.request('getLaunchProfileStatus', { id: profile.id }).then(result => {
      if (current) setStatus(result)
    }, error => { if (current) showErrorToast(errorText(error)) })
    return () => { current = false }
  }, [api, profile])
  const members = employees.filter(({ executionBackend }) => executionBackend && 'profileId' in executionBackend && executionBackend.profileId === profile.id)
  const version = update?.currentVersion ?? profile.observedProgram?.version ?? profile.verified?.version
  const programState = status && { available: '程序可用', changed: '程序已变化', unavailable: '程序不可用' }[status.status]
  return <SettingsLayout aria-label="本机 Agent 详情" title={<><AgentBrandIcon name={profile.name} executable={profile.executable} />{profile.name}</>}
    actions={<Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft />返回本机 Agent</Button>}>
    <SettingsSection first title="运行时" actions={<Button variant="secondary" size="sm" aria-label="编辑 Agent 配置" disabled={busy} onClick={onEdit}><Pencil />编辑配置</Button>}>
      <SettingsCard>
        <SettingsRow><span>启动程序</span><code className="local-agent-value">{profile.executable}</code></SettingsRow>
        {profile.args.length > 0 && <SettingsRow><span>启动参数</span><code className="local-agent-value">{profile.args.map(arg => JSON.stringify(arg)).join(' ')}</code></SettingsRow>}
        <SettingsRow><span>程序状态</span><div className="appearance-row-controls"><small title={status?.detail}>{programState ?? '尚未核对'}</small><Button size="sm" variant="secondary" disabled={busy} onClick={onTest}>测试连接</Button></div></SettingsRow>
        <SettingsRow><span>版本</span><div className="appearance-row-controls"><small>{version || '尚未记录'}{update?.latestVersion && ' → ' + update.latestVersion}</small>{update && <AgentUpdateButton item={update} />}</div></SettingsRow>
        {update?.blocked && <SettingsRow><span>更新说明</span><small>{update.blocked}</small></SettingsRow>}
      </SettingsCard>
    </SettingsSection>
    <SettingsSection title="登录配置"><SettingsCard>
      <SettingsRow><span>配置来源</span><small>{profile.useExistingLogin ? '使用本机已有配置' : '使用独立配置'}</small></SettingsRow>
      {profile.codexHome && <SettingsRow><span>配置目录</span><code className="local-agent-value">{profile.codexHome}</code></SettingsRow>}
    </SettingsCard></SettingsSection>
    <SettingsSection title="使用此 Agent 的数字员工"><SettingsCard>
      {members.length ? members.map(member => <SettingsRow key={member.id}>{member.name}</SettingsRow>) : <SettingsRow><small>暂无数字员工使用</small></SettingsRow>}
    </SettingsCard></SettingsSection>
    {profile.protocol === 'codex-app-server' && profile.verified && <SettingsSection title="模型" actions={<Button variant="secondary" size="sm" disabled={catalog.busy || busy}
      onClick={() => void catalog.run(async () => setModels(await api.request('getLaunchProfileModelCatalog', { id: profile.id })))}>读取模型</Button>}>
      {models && <SettingsCard>{models.length ? models.map(model => <SettingsRow key={model.value}>{model.displayName || model.value}</SettingsRow>) : <SettingsRow>程序没有返回可用模型。</SettingsRow>}</SettingsCard>}
    </SettingsSection>}
    <div className="mt-8"><Popconfirm open={confirmDelete} onOpenChange={setConfirmDelete} destructive pending={busy}
      trigger={<Button variant="outline" size="sm" disabled={busy}>删除连接</Button>}
      title={`删除「${profile.name}」的启动配置？`} confirmLabel="确认删除"
      onConfirm={() => { setConfirmDelete(false); onDelete() }} /></div>
  </SettingsLayout>
}
