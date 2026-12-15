/*
 * [INPUT]: 本机启动配置、数字员工、DesktopApi、更新通知及员工设置定位。
 * [OUTPUT]: 服务商列表与本机程序详情沿用设置页上移动效，进入详情时同步收起列表浮层，列表与详情共用连接测试、版本检查和启停操作。
 * [POS]: 设置 > 服务商，管理本机 Agent。
 */
import { useEffect, useRef, useState } from 'react'
import { notify as toast } from '@boai/ui/sonner'
import type { Connection, DigitalAgent, LaunchProfile } from '@boai/shared/domain'
import { localAgentProvider, type DetectedLocalAgent, type LocalConfigScanResult } from '@boai/shared/domain/local-configs'
import type { DesktopApi } from '@boai/shared/ipc'
import { errorText, Loading, showErrorToast, useMutation } from '@/components/common'
import { useDesktopNotifications } from '@/components/app-shell/notification-center'
import { MoreHorizontal, Pencil, Plug, Plus, Power, RefreshCw } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { FloatingLayerScope } from '@/components/ui/floating-layer-scope'
import { ProviderManager } from './provider-manager'
import { ConnectionSettings } from './connections'
import { LocalAgentDetails } from './local-agent-details'
import { AgentBrandIcon } from './local-agent-visuals'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { availableAgentCandidates } from './local-agent-catalog'
import { LocalAgentDialog, profileSelection, type AgentSelection } from './local-connections'
import { SettingsLayout, SettingsPageTransition, SettingsSection } from './settings-layout'

export interface LocalAgentTarget { profileId: string; requestId: string; profiles: LaunchProfile[] }

export function LocalAgents({ api, employees, refresh, active, target, connections = [] }: {
  api: DesktopApi; employees: DigitalAgent[]; refresh: () => Promise<void>; active: boolean; target?: LocalAgentTarget; connections?: Connection[]
}) {
  const [adding, setAdding] = useState(false)
  const inbox = useDesktopNotifications()
  const [profiles, setProfiles] = useState<LaunchProfile[]>([])
  const [loaded, setLoaded] = useState(false)
  const [readError, setReadError] = useState(false)
  const [reload, setReload] = useState(0)
  const [selectedId, setSelectedId] = useState<string>()
  const [editing, setEditing] = useState<AgentSelection | null>(null)
  const [scan, setScan] = useState<LocalConfigScanResult | null>(null)
  const [found, setFound] = useState<(AgentSelection & { source: DetectedLocalAgent }) | null>(null)
  const [directory, setDirectory] = useState<LocalConfigScanResult | null>(null)
  const [scanRevision, setScanRevision] = useState(0)
  const [releases, setReleases] = useState<Partial<Record<NonNullable<ReturnType<typeof localAgentProvider>>, string>>>({})
  const [scanning, setScanning] = useState(false)
  const [scanFailed, setScanFailed] = useState(false)
  const pendingScan = useRef<{ revision: number; api: DesktopApi; promise: Promise<LocalConfigScanResult> }>(undefined)
  const listEpoch = useRef(0)
  const openedTarget = useRef<string>(undefined)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const manualButton = useRef<HTMLButtonElement>(null)
  const { busy, run } = useMutation()
  const updates = inbox?.state?.agentUpdates
  const profileChanged = profiles.some(profile => updates?.some(item => item.profileId === profile.id && item.profileRevision > profile.revision))
  useEffect(() => {
    if (!active) { setAdding(false); setEditing(null); setFound(null); setDirectory(null); setScan(null); pendingScan.current = undefined; setSelectedId(undefined); return }
    if (target && openedTarget.current !== target.requestId) return
    let current = true
    setReadError(false)
    void api.request('listLaunchProfiles', undefined).then(items => {
      if (current) { setProfiles(items); setLoaded(true) }
    }, error => { if (current) { setReadError(true); showErrorToast(errorText(error)) } })
    return () => { current = false }
  }, [active, api, reload, profileChanged, target])
  useEffect(() => {
    if (!active || !target || openedTarget.current === target.requestId) return
    openedTarget.current = target.requestId
    const profile = target.profiles.find(item => item.id === target.profileId)
    setFound(null); setProfiles(target.profiles); setLoaded(true); setSelectedId(profile?.id)
    if (profile) setEditing(profileSelection(profile))
    else showErrorToast('原本机 Agent 配置已不存在，请在列表中核对连接。')
  }, [active, target])
  const showList = active && !selectedId && !found && (!target || openedTarget.current === target.requestId)
  useEffect(() => {
    if (!showList) return
    let current = true
    if (pendingScan.current?.revision !== scanRevision || pendingScan.current.api !== api) {
      pendingScan.current = { revision: scanRevision, api, promise: api.request('scanLocalAgents', undefined) }
    }
    setScanning(true)
    setScanFailed(false)
    void pendingScan.current.promise.then(result => {
      if (current) setScan(result)
    }, error => {
      if (current) { setScanFailed(true); showErrorToast(errorText(error)) }
    }).finally(() => { if (current) setScanning(false) })
    return () => { current = false; listEpoch.current++ }
  }, [api, scanRevision, showList])
  const choose = (item: AgentSelection) => {
    trigger.current = document.activeElement instanceof HTMLButtonElement ? document.activeElement : manualButton.current
    setEditing(item)
  }
  const reloadProfiles = () => setReload(value => value + 1)
  const profile = profiles.find(item => item.id === selectedId)
  const discovered = availableAgentCandidates(profiles, scan?.agents ?? [])
  const testConnection = (item: LaunchProfile | DetectedLocalAgent) => void run(async () => {
    if ('candidateId' in item) {
      const draft = await api.request('prepareDetectedLocalAgent', { candidateId: item.candidateId, global: true })
      const verified = await api.request('testLaunchProfileDraft', { ...draft, hostAccessAcknowledged: true })
      setFound(current => current?.source.candidateId === item.candidateId
        ? { ...current, source: { ...current.source, version: verified.version } } : current)
      toast.success(`程序已核对 · ${verified.name} ${verified.version}`)
      return
    }
    try {
      await api.request('testLaunchProfile', { id: item.id })
      toast.success(item.protocol === 'claude-cli' ? '程序已核对' : '连接测试成功')
    } finally { reloadProfiles() }
  })
  const checkUpdate = (item: LaunchProfile | DetectedLocalAgent) => {
    const provider = localAgentProvider(item)
    if (!provider) return
    void run(async () => {
      if ('id' in item && inbox && api.notifications) {
        const checked = await api.notifications.checkAgentUpdate(item.id)
        if (checked) {
          setReleases(current => ({ ...current, [provider]: checked.latestVersion ?? checked.currentVersion }))
          if (checked.blocked) toast.info(checked.blocked)
          else if (checked.latestVersion) inbox.offer(checked)
          else toast.success(`${item.name} 已是最新版本 · ${checked.currentVersion}`)
          return
        }
      }
      const latest = await api.request('getLocalAgentRelease', { provider })
      setReleases(current => ({ ...current, [provider]: latest }))
      toast.success(`${item.name} 最新版本 · ${latest}`)
    })
  }
  const toggleEnabled = (item: LaunchProfile | DetectedLocalAgent, enabled: boolean) => void run(async () => {
    const target = 'candidateId' in item ? { candidateId: item.candidateId } : { profileId: item.id }
    const result = await api.request('setLocalAgentEnabled', { ...target, enabled })
    if ('inUseBy' in result) {
      const names = result.inUseBy.join('、')
      toast.info(`${names} 正在使用 ${item.name}。请先更改${result.inUseBy.length === 1 ? '该员工' : '这些员工'}的模型，再关闭 ${item.name}。`)
      return
    }
    if ('candidateId' in item) {
      const source: DetectedLocalAgent = { ...item, disabled: enabled ? undefined : true }
      setFound(current => current?.source.candidateId === item.candidateId ? { ...current, source } : current)
      setScan(current => current && { ...current, agents: current.agents?.map(agent => agent.candidateId === item.candidateId ? source : agent) })
      setScanRevision(value => value + 1)
    } else {
      setProfiles(await api.request('listLaunchProfiles', undefined))
    }
    toast.success(enabled ? '本机 Agent 已启用' : '本机 Agent 已停用')
  })
  const selected = profile ?? found?.source
  const provider = selected && localAgentProvider(selected)
  const back = () => { setFound(null); setSelectedId(undefined) }
  const savedProfile = async (saved: LaunchProfile) => {
    setProfiles(items => [...items.filter(item => item.id !== saved.id), saved])
    if (found) { setSelectedId(saved.id); setFound(null) }
    reloadProfiles()
    await refresh().catch(error => showErrorToast(errorText(error)))
  }
  if (!active) return null
  return <>
    <SettingsPageTransition page={selected ? 'detail' : 'list'} active={active} className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <FloatingLayerScope active={!selected}>
        <div className="settings-content page-scroll settings-document-content" hidden={!!selected}>
          <SettingsLayout title="服务商" aria-label="服务商">
            <ConnectionSettings connections={connections} api={api} refresh={refresh} onAdd={() => setAdding(true)} addButton={addButton} />
            <SettingsSection title="本机 Agent" actions={<div className="flex min-w-0 items-center gap-2">
              <Tooltip><TooltipTrigger delay={500} render={<Button variant="ghost" size="icon-sm" disabled={scanning}
                aria-label="扫描本机 Agent" onClick={() => setScanRevision(value => value + 1)} />}>
                <RefreshCw className={scanning ? 'spinner' : undefined} />
              </TooltipTrigger><TooltipContent>重新扫描</TooltipContent></Tooltip>
              <Button ref={manualButton} variant="secondary" disabled={busy}
                onClick={() => choose({ manual: true, draft: { name: '', executable: '', args: [], useExistingLogin: true } })}><Plus />手动添加</Button>
            </div>}>
              {(profiles.length > 0 || discovered.length > 0) && <Card className="soft-divide-y gap-0 p-0">
                {profiles.map(item => <AgentRow key={item.id} label={`管理 ${item.name}`} name={item.name} executable={item.executable}
                  description={[item.disabled ? '已停用' : '已配置', item.verified?.name !== item.name ? item.verified?.name : undefined, item.observedProgram?.version ?? item.verified?.version].filter(Boolean).join(' · ')}
                  disabled={busy} enabled={!item.disabled} onTest={() => testConnection(item)}
                  onCheckUpdate={localAgentProvider(item) ? () => checkUpdate(item) : undefined} onToggle={() => toggleEnabled(item, !!item.disabled)} onEdit={() => setSelectedId(item.id)} />)}
                {discovered.map(item => <AgentRow key={item.candidateId} label={item.name + ' 配置'} name={item.name} executable={item.executable}
                  description={item.disabled ? '已停用' : item.availability === 'available' ? '在这台电脑上可用' : '已发现程序 · 当前未接入'}
                  disabled={busy || scanning || item.availability !== 'available'} enabled={!item.disabled} onTest={() => testConnection(item)}
                  onCheckUpdate={localAgentProvider(item) ? () => checkUpdate(item) : undefined} onToggle={() => toggleEnabled(item, !!item.disabled)} onEdit={() => void run(async () => {
                    const epoch = listEpoch.current
                    const draft = await api.request('prepareDetectedLocalAgent', { candidateId: item.candidateId, global: true })
                    if (epoch === listEpoch.current) setFound({ draft, source: item })
                  })} />)}
              </Card>}
              {readError && <Button size="sm" variant="secondary" onClick={reloadProfiles}>重新读取配置</Button>}
              {!profiles.length && !discovered.length && (!loaded && !readError || scanning ? <Loading>正在查找本机 Agent…</Loading> :
                <p className="text-ui-secondary text-muted-foreground">{scanFailed ? '扫描失败，可重新扫描或手动添加。' : '没有发现本机 Agent，可手动添加。'}</p>)}
              {!!scan?.skippedFiles && <p className="text-ui-caption text-muted-foreground">部分登录配置未能读取。</p>}
            </SettingsSection>
          </SettingsLayout>
        </div>
      </FloatingLayerScope>
      {selected && <LocalAgentDetails key={profile ? profile.id + ':' + profile.revision : found!.source.candidateId}
        api={api} profile={profile} found={profile ? undefined : found!} employees={employees} busy={busy}
        update={profile && updates?.find(item => item.profileId === profile.id && item.profileRevision >= profile.revision)}
        onReload={reloadProfiles} onBack={back} onEdit={() => choose(profile ? profileSelection(profile) : found!)}
        release={provider && releases[provider]} onCheckUpdate={provider ? () => checkUpdate(selected) : undefined}
        onTest={() => testConnection(selected)} onEnabledChange={enabled => toggleEnabled(selected, enabled)} />}
    </SettingsPageTransition>
    {adding && <ProviderManager api={api} connections={connections}
      onSaved={refresh} onClose={() => setAdding(false)} finalFocus={addButton} />}
    {editing && <LocalAgentDialog directory={directory} onDirectory={setDirectory} api={api} profiles={profiles} selection={editing} onChoose={setEditing}
      onSaved={savedProfile} onClose={() => { setEditing(null); setDirectory(null) }} finalFocus={trigger} />}
  </>
}

function AgentRow({ label, name, executable, description, disabled, enabled, onEdit, onTest, onCheckUpdate, onToggle }: {
  label: string; name: string; executable: string; description: string
  disabled: boolean; enabled: boolean; onEdit(): void; onTest(): void; onCheckUpdate?: () => void; onToggle(): void
}) {
  return <div className="local-agent-row">
    <AgentBrandIcon name={name} executable={executable} />
    <span className="min-w-0 flex-1"><strong className="block truncate">{name}</strong>
      <small className="connection-row-description block truncate" title={executable}>{description}</small></span>
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" disabled={disabled} aria-label={label} />}><MoreHorizontal /></DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onEdit}><Pencil />编辑</DropdownMenuItem>
        <DropdownMenuItem disabled={!enabled} onClick={onTest}><Plug />测试连接</DropdownMenuItem>
        <DropdownMenuItem disabled={!onCheckUpdate} onClick={onCheckUpdate}><RefreshCw />检查更新</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant={enabled ? 'destructive' : 'default'} onClick={onToggle}><Power />{enabled ? '停用' : '启用'}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  </div>
}
