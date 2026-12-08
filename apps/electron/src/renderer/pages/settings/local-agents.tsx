/*
 * [INPUT]: 本机启动配置、数字员工、DesktopApi、更新通知及员工设置定位。
 * [OUTPUT]: 独立设置页管理已配置和本机发现的 Agent，按启动配置 ID 打开详情或编辑器。
 * [POS]: 设置 > 本机 Agent。
 */
import { useEffect, useRef, useState } from 'react'
import { notify as toast } from '@boai/ui/sonner'
import type { DigitalAgent, LaunchProfile } from '@boai/shared/domain'
import type { LocalConfigScanResult } from '@boai/shared/domain/local-configs'
import type { DesktopApi } from '@boai/shared/ipc'
import { errorText, Loading, showErrorToast, useMutation } from '@/components/common'
import { useDesktopNotifications } from '@/components/app-shell/notification-center'
import { ChevronRight, Plus, Search } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { LocalAgentDetails } from './local-agent-details'
import { AgentBrandIcon } from './local-agent-visuals'
import { LocalAgentDialog, LocalAgentDiscovery, profileSelection, type AgentSelection } from './local-connections'
import { SettingsLayout, SettingsSection } from './settings-layout'

export interface LocalAgentTarget { profileId: string; requestId: string; profiles: LaunchProfile[] }

export function LocalAgents({ api, employees, refresh, active, target }: {
  api: DesktopApi; employees: DigitalAgent[]; refresh: () => Promise<void>; active: boolean; target?: LocalAgentTarget
}) {
  const inbox = useDesktopNotifications()
  const [profiles, setProfiles] = useState<LaunchProfile[]>([])
  const [loaded, setLoaded] = useState(false)
  const [readError, setReadError] = useState(false)
  const [reload, setReload] = useState(0)
  const [selectedId, setSelectedId] = useState<string>()
  const [editing, setEditing] = useState<AgentSelection | null>(null)
  const [scan, setScan] = useState<LocalConfigScanResult | null>(null)
  const [query, setQuery] = useState('')
  const openedTarget = useRef<string>(undefined)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const { busy, run } = useMutation()
  const updates = inbox?.state?.agentUpdates
  const profileChanged = profiles.some(profile => updates?.some(item => item.profileId === profile.id && item.profileRevision > profile.revision))
  useEffect(() => {
    if (!active) { setEditing(null); setScan(null); setSelectedId(undefined); return }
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
    setProfiles(target.profiles); setLoaded(true); setSelectedId(profile?.id)
    if (profile) setEditing(profileSelection(profile))
    else showErrorToast('原本机 Agent 配置已不存在，请在列表中核对连接。')
  }, [active, target])
  const choose = (item: AgentSelection) => {
    trigger.current = document.activeElement instanceof HTMLButtonElement ? document.activeElement : addButton.current
    setEditing(item)
  }
  const reloadProfiles = () => setReload(value => value + 1)
  const profile = profiles.find(item => item.id === selectedId)
  const search = query.trim().toLowerCase()
  const matching = profiles.filter(item => [item.name, item.verified?.name, item.executable].some(value => value?.toLowerCase().includes(search)))
  if (!active) return null
  return <>
    {profile ? <LocalAgentDetails key={profile.id + ':' + profile.revision} api={api} profile={profile} employees={employees} busy={busy}
      update={updates?.find(item => item.profileId === profile.id && item.profileRevision >= profile.revision)}
      onBack={() => setSelectedId(undefined)} onEdit={() => choose(profileSelection(profile))}
      onTest={() => void run(async () => {
        try { await api.request('testLaunchProfile', { id: profile.id }); toast.success(profile.protocol === 'claude-cli' ? '程序已核对' : '连接测试成功') }
        finally { reloadProfiles() }
      })}
      onDelete={() => void run(async () => {
        await api.request('deleteLaunchProfile', { id: profile.id })
        setProfiles(items => items.filter(item => item.id !== profile.id)); setSelectedId(undefined); reloadProfiles()
        await refresh()
      })} /> :
      <div className="settings-content page-scroll settings-document-content">
        <SettingsLayout title="本机 Agent" aria-label="本机 Agent" actions={<Button variant="secondary" ref={addButton} disabled={busy}
          onClick={() => choose({ manual: true, draft: { name: '', executable: '', args: [], useExistingLogin: true } })}><Plus />手动添加</Button>}>
          <SettingsSection first title="已配置" actions={<InputGroup className="max-w-52"><InputGroupAddon><Search /></InputGroupAddon>
            <InputGroupInput aria-label="搜索已配置的 Agent" placeholder="搜索已配置的 Agent" value={query} onChange={event => setQuery(event.target.value)} /></InputGroup>}>
            {matching.length ? <Card className="soft-divide-y gap-0 p-0">{matching.map(item =>
              <button key={item.id} className="local-agent-row" disabled={busy} aria-label={`管理 ${item.name}`} onClick={() => setSelectedId(item.id)}>
                <AgentBrandIcon name={item.name} executable={item.executable} />
                <span className="min-w-0 flex-1"><strong className="block truncate">{item.name}</strong>
                  <small className="connection-row-description block truncate">{item.verified ? [item.verified.name, item.verified.version].filter(Boolean).join(' · ') : '尚未核对'}</small></span>
                <ChevronRight size={16} />
              </button>)}</Card> : readError ? <Button size="sm" variant="secondary" onClick={reloadProfiles}>重新读取配置</Button> : !loaded ? <Loading /> :
              <p className="text-ui-secondary text-muted-foreground">{profiles.length ? '没有匹配的 Agent。' : '还没有配置本机 Agent。'}</p>}
          </SettingsSection>
          {loaded && <LocalAgentDiscovery busy={busy} run={run} result={scan} onResult={setScan} profiles={profiles} api={api} onChoose={choose} />}
        </SettingsLayout>
      </div>}
    {editing && <LocalAgentDialog onScan={setScan} api={api} profiles={profiles} selection={editing} onChoose={setEditing}
      onSaved={async () => { reloadProfiles(); await refresh().catch(error => showErrorToast(errorText(error))) }} onClose={() => setEditing(null)} finalFocus={trigger} />}
  </>
}
