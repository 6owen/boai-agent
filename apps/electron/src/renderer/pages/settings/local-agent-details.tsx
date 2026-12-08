/*
 * [INPUT]: 已保存的启动配置、实际程序状态、绑定员工与桌面更新通知。
 * [OUTPUT]: 固定面包屑顶栏返回本机 Agent 列表；运行时、登录来源、员工及模型目录在下方滚动。
 * [POS]: 本机 Agent 设置详情。
 */
import { useEffect, useState } from 'react'
import type { DigitalAgent, LaunchProfile, LaunchProfileStatus } from '@boai/shared/domain'
import type { DesktopApi } from '@boai/shared/ipc'
import type { AgentUpdate } from '@boai/shared/ipc/notifications'
import { errorText, showErrorToast, useMutation } from '@/components/common'
import { notify as toast } from '@boai/ui/sonner'
import { LocalAgentOptions } from './local-agent-options'
import { localAgentLogin, localAgentProvider, type DetectedLocalAgent } from '@boai/shared/domain/local-configs'
import type { AgentSelection } from './local-connections'
import { AgentBrandIcon } from './local-agent-visuals'
import { Pencil } from '@/components/icons'
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import { Popconfirm } from '@/components/ui/popconfirm'
import { AgentUpdateButton } from '@/components/app-shell/notification-center'
import { SettingsCard, SettingsRow, SettingsSection } from './settings-layout'

export function LocalAgentDetails({ api, profile, found, employees, update, busy, onBack, onEdit, onTest, onReload, onDelete }: {
  api: DesktopApi; profile?: LaunchProfile; found?: AgentSelection & { source: DetectedLocalAgent }; employees: DigitalAgent[]; update?: AgentUpdate; busy: boolean
  onBack(): void; onEdit(): void; onTest(): void; onReload(): void; onDelete(): void
}) {
  const [status, setStatus] = useState<LaunchProfileStatus>()
  const [release, setRelease] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const operation = useMutation()
  const [probe, setProbe] = useState<LaunchProfile['verified']>()
  const program = profile ?? found!.draft
  const login = localAgentLogin(program), provider = localAgentProvider(program)
  useEffect(() => {
    if (!profile) return
    let current = true
    void api.request('getLaunchProfileStatus', { id: profile.id }).then(result => {
      if (current) setStatus(result)
    }, error => { if (current) showErrorToast(errorText(error)) })
    return () => { current = false }
  }, [api, profile])
  const members = employees.filter(({ executionBackend }) => executionBackend && 'profileId' in executionBackend && executionBackend.profileId === profile?.id)
  const version = update?.currentVersion ?? profile?.observedProgram?.version ?? profile?.verified?.version ?? probe?.version ?? found?.source.version
  const disabled = !!(profile?.disabled || found?.source.disabled)
  const programState = disabled ? '已停用' : found ? '在这台电脑上可用' : status && { available: '程序可用', changed: '程序已变化', unavailable: '程序不可用' }[status.status]
  return <section aria-label="本机 Agent 详情" className="@container flex min-h-0 min-w-0 flex-1 flex-col">
    <header className="chat-header static px-6 @max-[480px]:px-4">
      <Breadcrumb aria-label="本机 Agent 导航" className="pointer-events-auto min-w-0">
        <BreadcrumbList className="flex-nowrap">
          <BreadcrumbItem className="shrink-0">
            <Button variant="ghost" size="content" className="-mx-1 px-1 py-1 text-muted-foreground" aria-label="返回服务商" onClick={onBack}>服务商</Button>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem className="min-w-0"><BreadcrumbPage className="truncate font-medium" title={program.name}>{program.name}</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    </header>
    <div className="settings-content page-scroll settings-document-content pt-6">
      <div className="appearance-settings settings-document">
        <div className="flex items-center gap-3">
          <AgentBrandIcon name={program.name} executable={program.executable} />
          <div className="min-w-0"><div className="flex flex-wrap items-center gap-2">
            <h2 className="m-0! text-ui-heading font-semibold">{program.name}</h2>
            {programState && <span className="rounded-full bg-muted px-2 py-0.5 text-ui-caption text-muted-foreground">{programState}</span>}
          </div><small className="text-muted-foreground">{members.length ? members.map(m => m.name).join('、') : '暂无数字员工使用'}</small></div>
        </div>
        <SettingsSection title="登录"><SettingsCard>
          <SettingsRow><div><span>{program.useExistingLogin ? '使用本机已有配置' : '使用独立配置'}</span>
            {login && <small className="block text-muted-foreground">{login.command}</small>}</div>
            {login && <Button size="sm" variant="secondary" disabled={disabled || operation.busy || busy || (!!profile && status?.status !== 'available')}
              onClick={() => void operation.run(async () => {
                await api.request('openLocalAgentLogin', profile ? { id: profile.id, expectedRevision: profile.revision } : { candidateId: found!.source.candidateId })
                toast.success('已打开登录终端')
              })}>重新连接</Button>}</SettingsRow>
          {program.codexHome && <SettingsRow><span>配置目录</span><code className="local-agent-value">{program.codexHome}</code></SettingsRow>}
        </SettingsCard></SettingsSection>
        <SettingsSection title="运行时" actions={<Button variant="secondary" size="sm" aria-label={profile ? '编辑 Agent 配置' : '添加配置'} disabled={disabled || busy} onClick={onEdit}><Pencil />{profile ? '编辑配置' : '添加配置'}</Button>}>
          <SettingsCard>
            <SettingsRow><span>启动程序</span><code className="local-agent-value">{program.executable}</code></SettingsRow>
            {program.args.length > 0 && <SettingsRow><span>启动参数</span><code className="local-agent-value">{program.args.map(arg => JSON.stringify(arg)).join(' ')}</code></SettingsRow>}
            <SettingsRow><span>版本</span><div className="appearance-row-controls"><small>{version || '尚未记录'}{release ? ' · 最新版本 ' + release : update?.latestVersion && ' → ' + update.latestVersion}</small>{provider && <Button size="sm" variant="secondary" disabled={operation.busy} onClick={() => void operation.run(async () => setRelease(await api.request('getLocalAgentRelease', { provider })))}>检查更新</Button>}{!disabled && update && <AgentUpdateButton item={update} />}</div></SettingsRow>
            <SettingsRow><span>连接测试</span><Button size="sm" variant="secondary" disabled={disabled || busy || operation.busy} onClick={profile ? onTest : () => void operation.run(async () => {
              const verified = await api.request('testLaunchProfileDraft', { ...found!.draft, hostAccessAcknowledged: true })
              setProbe(verified); toast.success(`程序已核对 · ${verified.name} ${verified.version}`)
            })}>测试连接</Button></SettingsRow>
            {found && provider && <SettingsRow><span>按需启动的运行时</span><Button size="sm" variant="secondary" disabled={disabled || operation.busy || busy} onClick={() => void operation.run(async () => {
              await api.request('restartLocalAgent', { candidateId: found.source.candidateId }); toast.success('新的运行时已通过连接测试')
            })}>重启</Button></SettingsRow>}
            {profile && <SettingsRow><span>重启运行时</span><Button variant="secondary" size="sm" disabled={disabled || operation.busy || busy} onClick={() => void operation.run(async () => {
              await api.request('restartLocalAgent', { id: profile.id, expectedRevision: profile.revision })
              onReload(); toast.success('运行时已重新启动并通过连接测试')
            })}>重启</Button></SettingsRow>}
            {update?.blocked && <SettingsRow><span>更新说明</span><small>{update.blocked}</small></SettingsRow>}
          </SettingsCard>
        </SettingsSection>
        {!disabled && <LocalAgentOptions api={api} profile={profile} program={program} candidateId={found?.source.candidateId} />}
        {profile && <div className="mt-8"><Popconfirm open={confirmDelete} onOpenChange={setConfirmDelete} destructive pending={busy}
          trigger={<Button variant="outline" size="sm" disabled={busy}>删除连接</Button>}
          title={`删除「${profile.name}」的启动配置？`} confirmLabel="确认删除"
          onConfirm={() => { setConfirmDelete(false); onDelete() }} /></div>}
      </div>
    </div>
  </section>
}
