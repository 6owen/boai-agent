/* The resizable catalog keeps add actions above its scrolling sidebar and shares the settings page's discovery results and editors. */
import { useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { connectionPresetIds, type Connection, type ConnectionPresetId, type LaunchProfile } from '@boai/shared/domain'
import type { DetectedLocalAgent, LocalConfigScanResult } from '@boai/shared/domain/local-configs'
import type { DesktopApi } from '@boai/shared/ipc'
import { errorText, GuardContext, Loading, showErrorToast } from '@/components/common'
import { useEditorGuard } from '@/components/common/use-editor-guard'
import { presets, ProviderMark } from '@/components/connection-provider-icon'
import { FolderOpen, Plus, Sparkles, Terminal, X } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ProviderGroups } from './provider-groups'
import { ConnectionEditor } from './connections'
import { LocalAgentEditor } from './local-agent-editor'
import { AgentBrandIcon } from './local-agent-visuals'
import { LocalAgentDialog, profileSelection, type AgentSelection } from './local-connections'
import { LocalModelImport } from './local-model-import'

type Selection =
  | { kind: 'api'; id: ConnectionPresetId }
  | { kind: 'import' }
  | { kind: 'profile'; profile: LaunchProfile }
  | { kind: 'detected'; candidate: DetectedLocalAgent }

const firstProvider: Selection = { kind: 'api', id: 'deepseek' }
function selectionKey(value: Selection) {
  switch (value.kind) {
    case 'api': return value.id
    case 'profile': return 'profile:' + value.profile.id
    case 'detected': return 'candidate:' + value.candidate.candidateId
    case 'import': return value.kind
  }
}

function DetectedAgentFields({ api, candidate, onSaved, onWorking }: {
  api: DesktopApi; candidate: DetectedLocalAgent; onSaved(profile: LaunchProfile): Promise<void>; onWorking(busy: boolean): void
}) {
  const [draft, setDraft] = useState<AgentSelection['draft']>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let current = true
    setFailed(false)
    void api.request('prepareDetectedLocalAgent', { candidateId: candidate.candidateId, global: true }).then(
      value => { if (current) setDraft(value) },
      error => { if (current) { setFailed(true); showErrorToast(errorText(error)) } },
    )
    return () => { current = false }
  }, [api, candidate.candidateId, attempt])
  if (failed) return <Button variant="secondary" onClick={() => setAttempt(n => n + 1)}>重新读取配置</Button>
  if (!draft) return <Loading>正在读取配置…</Loading>
  return <LocalAgentEditor api={api} initial={draft} onWorking={onWorking} onSaved={onSaved} />
}

export function ProviderManager({ api, connections, profiles, discovered, onSaved, onProfileSaved, onClose, finalFocus }: {
  api: DesktopApi; connections: Connection[]; profiles: LaunchProfile[]; discovered: DetectedLocalAgent[]
  onSaved(): Promise<void>; onProfileSaved(profile: LaunchProfile): Promise<void>; onClose(): void; finalFocus: RefObject<HTMLButtonElement | null>
}) {
  const [selected, setSelected] = useState<Selection>(firstProvider)
  const [custom, setCustom] = useState<'api' | 'agent' | null>(null)
  const [working, setWorking] = useState(false)
  const apiButton = useRef<HTMLButtonElement>(null), agentButton = useRef<HTMLButtonElement>(null)
  const guard = useContext(GuardContext)
  const navigate = (next: () => void) => guard.navigate(next, { resetOnDiscard: false })
  const key = selectionKey(selected)
  const select = (next: Selection) => { if (selectionKey(next) !== key) navigate(() => setSelected(next)) }
  const done = async (profile: LaunchProfile) => { await onProfileSaved(profile); guard.saved(onClose) }
  const row = (next: Selection, label: string, icon: ReactNode, disabled = false) =>
    <Button key={selectionKey(next)} variant="ghost" size="content" className="contact-manager-menu" aria-pressed={selectionKey(next) === key}
      disabled={disabled || working} onClick={() => select(next)}>{icon}<span className="truncate">{label}</span></Button>
  const title = selected.kind === 'api' ? presets[selected.id].label : selected.kind === 'import' ? '导入本机模型配置'
    : selected.kind === 'profile' ? selected.profile.name : selected.candidate.name
  const close = () => { if (!custom && !working) navigate(onClose) }
  return <Dialog open onOpenChange={open => { if (!open) close() }}>
    <DialogContent aria-label="添加连接" className="contact-manager provider-manager" showCloseButton={false} initialFocus={false} finalFocus={finalFocus}
      style={{ display: 'flex', gap: 0, width: 'var(--contact-manager-width)', maxWidth: 'none', height: 'var(--contact-manager-height)', padding: 0, overflow: 'hidden' }}>
      <ResizablePanelGroup orientation="horizontal" className="min-h-0 min-w-0 flex-1">
        <ResizablePanel defaultSize="220px" minSize="165px" maxSize="45%">
          <aside className="contact-manager-sidebar provider-manager-sidebar" aria-label="服务商列表">
            <header className="contact-manager-sidebar-heading">
              <Sparkles /><span className="mr-auto">服务商</span>
              <Tooltip><TooltipTrigger delay={500} render={<Button ref={agentButton} variant="ghost" size="icon-xs" aria-label="添加自定义 ACP 服务商" disabled={working} onClick={() => setCustom('agent')}><Terminal /></Button>} />
                <TooltipContent>添加自定义 ACP 服务商</TooltipContent></Tooltip>
              <Tooltip><TooltipTrigger delay={500} render={<Button ref={apiButton} variant="ghost" size="icon-xs" aria-label="添加自定义服务商" disabled={working} onClick={() => setCustom('api')}><Plus /></Button>} />
                <TooltipContent>添加自定义服务商</TooltipContent></Tooltip>
            </header>
            <ScrollArea className="min-h-0 flex-1" viewportProps={{ className: 'overscroll-contain scroll-fade-y scroll-fade-6', 'aria-label': '服务商分组' }}>
              <div className="px-3 pb-5">
                <ProviderGroups
                  providers={connectionPresetIds.filter(id => id !== 'openai-compatible').map(id => row({ kind: 'api', id }, presets[id].label, <ProviderMark preset={presets[id]} />))}
                  importAction={row({ kind: 'import' }, '导入本机配置', <FolderOpen />)}
                  agents={[
                    ...profiles.map(profile => row({ kind: 'profile', profile }, profile.name, <AgentBrandIcon {...profile} />)),
                    ...discovered.map(candidate => row({ kind: 'detected', candidate }, candidate.name, <AgentBrandIcon {...candidate} />, candidate.availability !== 'available')),
                  ]}
                />
              </div>
            </ScrollArea>
          </aside>
        </ResizablePanel>
        <ResizableHandle className="resize-handle bg-transparent hover:bg-ring data-[separator=hover]:bg-ring data-[separator=active]:bg-ring" aria-label="调整服务商列表宽度" />
        <ResizablePanel minSize="55%">
          <section className="contact-manager-main h-full">
            <header className="contact-manager-header">
              <DialogTitle>{title}</DialogTitle>
              <Button variant="ghost" size="icon-sm" aria-label="关闭模型连接配置" disabled={working} onClick={close}><X /></Button>
            </header>
            <div key={key} className="provider-manager-fields">
              {selected.kind === 'api' && <ConnectionEditor inline api={api} presetId={selected.id} onWorking={setWorking} onSaved={onSaved} onCancel={onClose} />}
              {selected.kind === 'import' && <LocalModelImport api={api} connections={connections} onWorking={setWorking} onBack={() => select(firstProvider)}
                onSaved={async () => { await onSaved(); guard.saved(onClose) }} />}
              {selected.kind === 'profile' && <LocalAgentEditor api={api} initial={profileSelection(selected.profile).draft} onWorking={setWorking} onSaved={done} />}
              {selected.kind === 'detected' && <DetectedAgentFields api={api} candidate={selected.candidate} onWorking={setWorking} onSaved={done} />}
            </div>
          </section>
        </ResizablePanel>
      </ResizablePanelGroup>
      {custom && <CustomProviderDialog kind={custom} api={api} profiles={profiles} onSaved={onSaved} onProfileSaved={onProfileSaved}
        onClose={() => setCustom(null)} finalFocus={custom === 'api' ? apiButton : agentButton} />}
    </DialogContent>
  </Dialog>
}

function CustomProviderDialog({ kind, api, profiles, onSaved, onProfileSaved, onClose, finalFocus }: {
  kind: 'api' | 'agent'; api: DesktopApi; profiles: LaunchProfile[]; onSaved(): Promise<void>
  onProfileSaved(profile: LaunchProfile): Promise<void>; onClose(): void; finalFocus: RefObject<HTMLButtonElement | null>
}) {
  const { guard, confirmation } = useEditorGuard({ reset() {} })
  const [agent, setAgent] = useState<AgentSelection>({ manual: true, draft: { name: '', executable: '', args: [], useExistingLogin: true } })
  const [directory, setDirectory] = useState<LocalConfigScanResult | null>(null)
  return <GuardContext.Provider value={guard}>
    {kind === 'api'
      ? <ConnectionEditor api={api} onSaved={onSaved} onCancel={onClose} finalFocus={finalFocus} />
      : <LocalAgentDialog api={api} profiles={profiles} directory={directory} onDirectory={setDirectory} selection={agent} onChoose={setAgent}
          customAcp onSaved={onProfileSaved} onClose={onClose} finalFocus={finalFocus} />}
    {confirmation}
  </GuardContext.Provider>
}
