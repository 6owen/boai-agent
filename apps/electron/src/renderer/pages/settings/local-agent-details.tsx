/*
 * [INPUT]: 已保存的启动配置、实际程序状态、绑定员工与桌面更新通知。
 * [OUTPUT]: 顶栏面包屑及关闭按钮返回服务商列表；状态标签及使用开关反映当前启停状态，启用时可管理运行时和模型。
 * [POS]: 本机 Agent 设置详情，固定顶栏下的正文使用 ScrollFade。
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
import { X } from '@/components/icons'
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ScrollFade } from '@/components/ui/scroll-fade'
import { Switch } from '@/components/ui/switch'
import { AgentUpdateButton } from '@/components/app-shell/notification-center'
import { SettingsCard, SettingsHelp, SettingsRow, SettingsSection } from './settings-layout'

const programStates = {
  available: { label: '可用', color: 'bg-chart-2/10 text-chart-2' },
  changed: { label: '程序已变化', color: 'bg-chart-3/10 text-chart-3' },
  unavailable: { label: '不可用', color: 'bg-destructive/10 text-destructive' },
  disabled: { label: '已停用', color: 'border-border text-muted-foreground' },
  checking: { label: '检测中', color: 'bg-muted text-muted-foreground' },
  unknown: { label: '状态未知', color: 'bg-muted text-muted-foreground' },
}
const actionSize = 'w-20 shrink-0'

export function LocalAgentDetails({ api, profile, found, employees, update, release, busy, onBack, onEdit, onTest, onCheckUpdate, onReload, onEnabledChange }: {
  api: DesktopApi; profile?: LaunchProfile; found?: AgentSelection & { source: DetectedLocalAgent }; employees: DigitalAgent[]; update?: AgentUpdate; release?: string; busy: boolean
  onBack(): void; onEdit(): void; onTest(): void; onCheckUpdate?: () => void; onReload(): void; onEnabledChange(enabled: boolean): void
}) {
  const [status, setStatus] = useState<LaunchProfileStatus['status'] | 'checking' | 'unknown'>('checking')
  const operation = useMutation()
  const program = profile ?? found!.draft
  const login = localAgentLogin(program), provider = localAgentProvider(program)
  useEffect(() => {
    if (!profile || profile.disabled) return
    let current = true
    void api.request('getLaunchProfileStatus', { id: profile.id }).then(result => {
      if (current) setStatus(result.status)
    }, error => { if (current) { setStatus('unknown'); showErrorToast(errorText(error)) } })
    return () => { current = false }
  }, [api, profile])
  const members = employees.filter(({ executionBackend }) => executionBackend && 'profileId' in executionBackend && executionBackend.profileId === profile?.id)
  const version = update?.currentVersion ?? profile?.observedProgram?.version ?? profile?.verified?.version ?? found?.source.version
  const disabled = !!(profile?.disabled || found?.source.disabled)
  const programState = programStates[disabled ? 'disabled' : found ? 'available' : status]
  const latest = release ?? update?.latestVersion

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
      <Button variant="ghost" size="icon-sm" className="pointer-events-auto shrink-0" aria-label="关闭本机 Agent 详情" onClick={onBack}><X /></Button>
    </header>
    <ScrollFade className="settings-content page-scroll settings-document-content pt-6">
      <div className="appearance-settings settings-document">
        <div className="flex items-center gap-3">
          <AgentBrandIcon name={program.name} executable={program.executable} />
          <div className="min-w-0"><div className="flex flex-wrap items-center gap-2">
            <h2 className="m-0! text-ui-heading font-semibold">{program.name}</h2>
            <Badge variant="outline" role="status" className={`gap-1.5 border-transparent ${programState.color}`}><span aria-hidden="true" className="size-1.5 rounded-full bg-current" />{programState.label}</Badge>
          </div><small className="text-muted-foreground">{members.length ? members.map(m => m.name).join('、') : '暂无数字员工使用'}</small></div>
        </div>
        {!disabled && <>
          <SettingsSection title="登录"><SettingsCard>
            <SettingsRow><div className="flex min-w-0 items-center gap-1"><span>{program.useExistingLogin ? '使用本机已有配置' : '使用独立配置'}</span>
              {login && <SettingsHelp label="登录命令说明" delay={500}>{login.command}</SettingsHelp>}</div>
              {login && <Button size="sm" variant="secondary" disabled={operation.busy || busy || (!!profile && status !== 'available')}
                onClick={() => void operation.run(async () => {
                  await api.request('openLocalAgentLogin', profile ? { id: profile.id, expectedRevision: profile.revision } : { candidateId: found!.source.candidateId })
                  toast.success('已打开登录终端')
                })}>重新连接</Button>}</SettingsRow>
            {program.codexHome && <SettingsRow><span>配置目录</span><code className="local-agent-value">{program.codexHome}</code></SettingsRow>}
          </SettingsCard></SettingsSection>
          <SettingsSection title="运行时" actions={<Button variant="ghost" size="sm" aria-label={profile ? '编辑 Agent 配置' : '添加配置'} disabled={busy || operation.busy} onClick={onEdit}>{profile ? '编辑配置' : '添加配置'}</Button>}>
            <SettingsCard>
              <SettingsRow><span>启动程序</span><code className="local-agent-value">{program.executable}</code></SettingsRow>
              {program.args.length > 0 && <SettingsRow><span>启动参数</span><code className="local-agent-value">{program.args.map(arg => JSON.stringify(arg)).join(' ')}</code></SettingsRow>}
              <SettingsRow>
                <div className="flex min-w-0 flex-wrap items-baseline gap-x-2"><span className="font-medium">版本</span><small className="text-muted-foreground">{version || '尚未记录'}{latest && latest !== version && ` · 最新版本 ${latest}`}</small></div>
                <div className="appearance-row-controls">
                  {onCheckUpdate && <Button size="sm" variant="secondary" className={actionSize} disabled={operation.busy || busy} onClick={onCheckUpdate}>检查更新</Button>}
                  {update && <AgentUpdateButton item={update} />}
                </div>
              </SettingsRow>
              <SettingsRow><span>连接测试</span><Button size="sm" variant="secondary" className={actionSize} disabled={busy || operation.busy} onClick={onTest}>测试连接</Button></SettingsRow>
              {(profile || provider) && <SettingsRow><span>{profile ? '重启运行时' : '按需启动的运行时'}</span>
                <Button variant="secondary" size="sm" className={actionSize} disabled={operation.busy || busy} onClick={() => void operation.run(async () => {
                  await api.request('restartLocalAgent', profile ? { id: profile.id, expectedRevision: profile.revision } : { candidateId: found!.source.candidateId })
                  if (profile) onReload()
                  toast.success(profile ? '运行时已重新启动并通过连接测试' : '新的运行时已通过连接测试')
                })}>重启</Button></SettingsRow>}
              {update?.blocked && <SettingsRow><span>更新说明</span><small>{update.blocked}</small></SettingsRow>}
            </SettingsCard>
          </SettingsSection>
          <LocalAgentOptions api={api} profile={profile} program={program} candidateId={found?.source.candidateId} />
        </>}
        <SettingsSection title="使用"><SettingsCard>
          <SettingsRow><span>使用 {program.name}</span>
            <Switch aria-label={`使用 ${program.name}`} checked={!disabled} disabled={busy || operation.busy} onCheckedChange={onEnabledChange} /></SettingsRow>
        </SettingsCard></SettingsSection>
      </div>
    </ScrollFade>
  </section>
}
