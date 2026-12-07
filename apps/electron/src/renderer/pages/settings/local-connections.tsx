/*
 * [INPUT]: 本机扫描候选、启动配置和本机 Agent 编辑器。
 * [OUTPUT]: 在本机发现程序、按来源准备草稿、手动选择目录和编辑已保存的启动配置。
 * [POS]: 本机 Agent 设置；扫描只列候选，明确保存后才添加连接。
 */
import { useContext, useEffect, useRef, useState, type RefObject } from 'react'
import type { LaunchProfile } from '@boai/shared/domain'
import type { DetectedLocalAgent, LocalConfigScanResult } from '@boai/shared/domain/local-configs'
import type { DesktopApi } from '@boai/shared/ipc'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { ChevronRight, FolderOpen, LoaderCircle, RefreshCw } from '@/components/icons/index'
import { GuardContext, useMutation } from '@/components/common/index'
import { AgentBrandIcon, LocalAgentIllustration } from './local-agent-visuals'
import { LocalAgentEditor, type LocalAgentDraft } from './local-agent-editor'
import { ConnectionDialogLayout, ConnectionSettingRow } from './connection-layout'
import { SettingsSection } from './settings-layout'

type Operation = Pick<ReturnType<typeof useMutation>, 'busy' | 'run'>
export type AgentSelection = { draft: LocalAgentDraft; manual?: boolean; source?: DetectedLocalAgent }

export function profileSelection(profile: LaunchProfile): AgentSelection {
  const { revision, executableHash: _, verified: _verified, observedProgram: _observed, hostAccessAcknowledged: _ack, ...fields } = profile
  return { draft: { ...fields, expectedRevision: revision } }
}

function matchesCandidate(profile: LaunchProfile, item: DetectedLocalAgent) {
  return (profile.protocol ?? 'acp') === item.protocol
    && profile.runtimePlugin?.pluginId === item.runtimePlugin?.pluginId
    && profile.runtimePlugin?.providerId === item.runtimePlugin?.providerId
    && (item.localConfigId ? profile.localConfigId === item.localConfigId : !profile.localConfigId && profile.executable === item.executable)
}

function CandidateRows({ result, profiles, api, onChoose, busy, run, includeConfigured = false }: {
  result: LocalConfigScanResult; profiles: LaunchProfile[]; api: DesktopApi; onChoose: (item: AgentSelection) => void; includeConfigured?: boolean
} & Operation) {
  const mounted = useRef(false)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  const items = (result.agents ?? []).filter(item => includeConfigured || !profiles.some(profile => matchesCandidate(profile, item)))
  return <>
    {items.length ? <Card className="soft-divide-y gap-0 p-0">{items.map(item =>
      <button type="button" key={item.candidateId} className="local-agent-row" disabled={busy || item.availability !== 'available'}
        aria-label={item.name + ' 配置'} onClick={() => void run(async () => {
          const profile = profiles.find(value => matchesCandidate(value, item))
          const selected = profile ? profileSelection(profile) : { draft: await api.request('prepareDetectedLocalAgent', { candidateId: item.candidateId }) }
          if (mounted.current) onChoose({ ...selected, source: item })
        })}>
        <AgentBrandIcon name={item.name} executable={item.executable} />
        <span className="min-w-0 flex-1"><strong className="block truncate">{item.name}</strong>
          <small className="connection-row-description block truncate" title={item.executable}>{item.availability === 'available' ? item.sourcePath ?? item.executable : '已发现程序 · 当前未接入'}</small></span>
        {includeConfigured && profiles.some(profile => matchesCandidate(profile, item)) && <small>已导入</small>}
        <ChevronRight size={16} />
      </button>)}</Card> : <p className="text-ui-secondary text-muted-foreground">{includeConfigured ? '这个目录没有找到 Agent。' : '没有发现尚未配置的本机 Agent。'}</p>}
    {(result.truncated || result.skippedFiles > 0) && <p className="text-ui-caption text-muted-foreground">部分文件未能读取，可在手动添加时选择具体目录。</p>}
  </>
}

export function LocalAgentDiscovery({ profiles, api, onChoose, result, onResult, busy, run }: {
  profiles: LaunchProfile[]; api: DesktopApi; onChoose: (selection: AgentSelection) => void
  result: LocalConfigScanResult | null; onResult: (result: LocalConfigScanResult) => void
} & Operation) {
  return <SettingsSection title="在本机发现" actions={<Button type="button" variant="ghost" size="sm" aria-label="扫描本机 Agent"
    disabled={busy} onClick={() => void run(async () => {
      const found = await api.request('scanLocalConnections', {})
      if (found) onResult(found)
    })}>{busy ? <LoaderCircle className="spinner" /> : <RefreshCw />}{result ? '重新扫描' : '扫描本机'}</Button>}>
    {result && <CandidateRows busy={busy} run={run} result={result} api={api} profiles={profiles} onChoose={onChoose} />}
  </SettingsSection>
}

export function LocalAgentDialog({ profiles, api, selection, onChoose, onSaved, onClose, onScan, finalFocus }: {
  profiles: LaunchProfile[]; api: DesktopApi; selection: AgentSelection; onChoose: (value: AgentSelection) => void
  onScan: (result: LocalConfigScanResult) => void; onSaved: () => Promise<void>; onClose: () => void; finalFocus: RefObject<HTMLButtonElement | null>
}) {
  const [editorBusy, setEditorBusy] = useState(false)
  const [directory, setDirectory] = useState<LocalConfigScanResult | null>(null)
  const { busy, run } = useMutation(), guard = useContext(GuardContext)
  const working = busy || editorBusy
  const close = () => { if (!working) guard.navigate(onClose, { resetOnDiscard: false }) }
  const directoryLoader = <div>
    <Button type="button" variant="ghost" size="sm" disabled={working} onClick={() => void run(async () => {
      const found = await api.request('scanLocalConnections', { chooseDirectory: true })
      if (found) { setDirectory(found); onScan(found) }
    })}>{busy ? <LoaderCircle className="spinner" /> : <FolderOpen />}选择目录加载</Button>
    {directory && <div aria-label="目录中的配置"><CandidateRows busy={working} run={run} includeConfigured api={api} profiles={profiles} result={directory}
      onChoose={value => guard.navigate(() => onChoose(value), { resetOnDiscard: false })} /></div>}
  </div>
  return <Dialog open onOpenChange={open => { if (!open) close() }}>
    <ConnectionDialogLayout choosing={false} label={selection.draft.id ? '编辑 Agent 配置' : '添加本机 Agent'}
      title={selection.manual ? '手动添加 Agent' : '配置本机 Agent'} illustration={<LocalAgentIllustration configuring />}
      working={working} onClose={close} closeLabel="关闭 Agent 配置" finalFocus={finalFocus} initialFocus={false}>
      <LocalAgentEditor key={selection.draft.id ?? selection.source?.candidateId ?? 'manual'} api={api} initial={selection.draft} manual={selection.manual} onBack={onClose} onWorking={setEditorBusy} pending={busy}
        leading={selection.manual ? directoryLoader : undefined}
        details={selection.source?.sourcePath && <ConnectionSettingRow label="配置文件" icon={<FolderOpen />}><Input aria-label="配置文件" readOnly value={selection.source.sourcePath} /></ConnectionSettingRow>}
        onSaved={async () => { await onSaved(); guard.saved(onClose) }} />
    </ConnectionDialogLayout>
  </Dialog>
}
