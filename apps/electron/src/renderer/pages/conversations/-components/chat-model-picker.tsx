/*
 * [INPUT]: 当前员工、待生效选择、服务商连接与实际模型目录。
 * [OUTPUT]: 会话标题栏模型选择器。浏览服务商与搜索只改变面板，选择模型或强度沿原保存回调提交。
 * [POS]: 单员工会话与首发草稿共用，布局参考 OpenBot 的 ProviderModelPicker。
 */
import { ErrorToast } from '@/components/common/error-feedback'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { ChatModelSelection, Connection, DigitalAgent, ExecutionBackend, LaunchProfile, Snapshot } from '@boai/shared/domain'
import type { DesktopApi } from '@boai/shared/ipc'
import { chatModelForAgent, chatSelection } from '@boai/shared/domain'
import { errorText } from '@/components/common'
import { Check, ChevronDownIcon, ModelAlt, Plus, RefreshCw, Settings } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { SelectField } from '@/components/ui/select-field'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ProviderIcon, providers } from '@/components/connection-provider-icon'
import { AgentBrandIcon } from '@/pages/settings/local-agent-visuals'
import { composerEffortPatch, composerEfforts, composerModelPatch, composerSourceKey, composerSources, effortNames, type ComposerModel } from '../composer-model-state'
import type { ComposerAgentSaveResult } from './composer-toolbar'

function SourceIcon({ backend, profile, connection }: { backend: ExecutionBackend; profile?: LaunchProfile; connection?: Connection }) {
  if (backend.kind === 'mastra-model') return connection ? <ProviderIcon provider={connection.provider} gateway={!!connection.gateway} /> : <ModelAlt />
  const name = profile?.name ?? (backend.kind === 'runtime-plugin' ? backend.providerId : backend.kind.split('-')[0])
  return <AgentBrandIcon name={name} executable={profile?.executable} />
}

export function ChatModelPicker({ api, agent, snapshot, locked, onSave, onConfigure, onProviders }: {
  api: DesktopApi; agent: DigitalAgent; snapshot: Snapshot; locked: boolean;
  onSave(agent: DigitalAgent, selection: ChatModelSelection): Promise<ComposerAgentSaveResult>; onConfigure(agent: DigitalAgent): void; onProviders(): void
}) {
  const [open, setOpen] = useState(false), [profiles, setProfiles] = useState<LaunchProfile[]>([])
  const [catalogs, setCatalogs] = useState<Record<string, { source: string; revision: number; models: ComposerModel[] }>>({})
  const [loading, setLoading] = useState(false), [saving, setSaving] = useState(false)
  const [query, setQuery] = useState('')
  const [browsedEffort, setBrowsedEffort] = useState<string>()
  const search = useRef<HTMLInputElement>(null)
  const radioName = useId()
  const [error, setError] = useState(''), [revision, setRevision] = useState(0)
  const pending = snapshot.pendingAgentModels?.[agent.id]
  const committed = useMemo(() => pending ? chatModelForAgent(agent, pending) : agent, [agent, pending])
  const [browsedKey, setBrowsedKey] = useState<string>()
  const selected = chatSelection(committed)
  const selectedKey = composerSourceKey(selected)
  const sources = composerSources(agent, snapshot.connections, profiles)
  const selectedSource = sources.find(item => item.key === selectedKey)
  const browsed = sources.find(item => item.key === browsedKey) ?? selectedSource ??
    (selected.executionBackend.kind === 'mastra-model' && !selected.connectionId ? sources[0] : undefined)
  const switching = !!browsed && browsed.key !== selectedKey
  const choice = switching ? { executionBackend: browsed.executionBackend, connectionId: browsed.connectionId, modelId: '', effort: '' } : selected
  const preview = switching ? chatModelForAgent(agent, choice) : committed
  const flight = useRef(false), alive = useRef(true)
  const trigger = useRef<HTMLButtonElement>(null), afterClose = useRef<(() => void) | undefined>(undefined)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  useEffect(() => { setError('') }, [agent.id, agent.configVersion])
  const backend = choice.executionBackend, native = backend.kind !== 'mastra-model'
  const profileId = native ? backend.profileId : ''
  const connection = snapshot.connections.find(item => item.id === choice.connectionId)
  const profile = profiles.find(item => item.id === profileId)
  const localCatalog = native && !choice.connectionId && !!profile && !profile.disabled
  const catalogKey = browsed?.key ?? selectedKey
  const catalog = catalogs[catalogKey]
  const source = JSON.stringify([agent.id, backend, connection, profile?.revision, profile?.verified?.checkedAt])
  useEffect(() => {
    if (!open) return
    let current = true
    void api.request('listLaunchProfiles', undefined).then(value => { if (current) setProfiles(value) }, failure => { if (current) setError(errorText(failure)) })
    return () => { current = false }
  }, [api, open])
  useEffect(() => {
    if (!open) return
    setError('')
    if (catalog?.source === source && catalog.revision === revision) { setLoading(false); return }
    let current = true
    const request = localCatalog
      ? api.request('getLaunchProfileModelCatalog', { id: profile!.id })
      : connection
        ? api.request('getConnectionModelCatalog', { id: connection.id, expectedRevision: connection.revision })
          .then(value => value.models.map(model => ({ value: model.id, displayName: model.name, supportedEffortLevels: model.reasoningLevels })))
        : undefined
    if (!request) { setLoading(false); return }
    setLoading(true)
    void request.then(value => { if (current) { setCatalogs(previous => ({ ...previous, [catalogKey]: { source, revision, models: value } })); setLoading(false) } }, failure => { if (current) { setError(errorText(failure)); setLoading(false) } })
    return () => { current = false }
  }, [api, open, source, catalogKey, revision])
  const effective = choice.modelId || connection?.defaultModel || ''
  const selectedConnection = snapshot.connections.find(item => item.id === selected.connectionId)
  const selectedProfile = profiles.find(item => selected.executionBackend.kind !== 'mastra-model' && item.id === selected.executionBackend.profileId)
  const selectedModel = selected.modelId || selectedConnection?.defaultModel
  const currentLabel = catalogs[selectedKey]?.models.find(model => model.value === selectedModel)?.displayName || selectedModel || (selected.executionBackend.kind === 'mastra-model' ? '选择模型' : '本机默认模型')
  const running = chatSelection(agent)
  const pendingLabel = [
    composerSourceKey(running) !== selectedKey ? sources.find(item => item.key === selectedKey)?.label : '',
    currentLabel,
    selected.effort !== running.effort ? effortNames[selected.effort] ?? (selected.effort || '默认') : '',
  ].filter(Boolean).join(' · ')
  const modelMap = new Map<string, ComposerModel>()
  for (const model of (catalog?.source === source ? catalog.models : [])) modelMap.set(model.value, { ...modelMap.get(model.value), ...model })
  if (effective && connection && !modelMap.has(effective)) modelMap.set(effective, { value: effective })
  const models = [...modelMap.values()]
  const defaultModel = connection?.defaultModel ? models.find(model => model.value === connection.defaultModel) : models.find(model => model.isDefault)
  const options = native ? [{ value: '', displayName: connection?.gateway ? '使用网关连接默认模型' : '使用本机 Agent 默认模型',
    supportedEffortLevels: defaultModel?.supportedEffortLevels }, ...models] : models
  const canRefresh = localCatalog || !!connection
  const previewModel = defaultModel ?? models[0]
  const efforts = composerEfforts(switching && previewModel ? { ...preview, modelId: previewModel.value } : preview, connection, models)
  const defaultEffort = native ? '' : 'auto'
  const requestedEffort = switching ? browsedEffort ?? selected.effort : choice.effort
  const effort = efforts.includes(requestedEffort) ? requestedEffort : defaultEffort
  const unavailable = native ? !profile || !!choice.connectionId && !connection : !connection
  const disabled = locked || saving || unavailable
  const save = async (next: DigitalAgent) => {
    if (disabled || flight.current) return
    flight.current = true; setSaving(true); setError('')
    try {
      const result = await onSave(agent, chatSelection(next))
      if (!alive.current) return
      if (result.status === 'saved') { setOpen(false) }
      else if (result.status === 'not-submitted') setError('当前无法保存，请等待进行中的操作结束。')
    } catch (failure) { if (alive.current) { setError(errorText(failure)) } }
    finally { flight.current = false; if (alive.current) setSaving(false) }
  }
  const selectModel = (value: string) => {
    const model = options.find(item => item.value === value)
    if (!model || (!switching && value === (native ? selected.modelId : effective))) return
    const next = { ...preview, ...composerModelPatch(preview, model) }
    const levels = composerEfforts(next, connection, models)
    if (switching && levels.includes(requestedEffort)) Object.assign(next, composerEffortPatch(next, requestedEffort))
    else if (!native && next.thinkingLevel && !levels.includes(next.thinkingLevel)) next.thinkingLevel = 'auto'
    void save(next)
  }
  const term = query.trim().toLowerCase()
  const filtered = options.filter(model => !term || model.value.toLowerCase().includes(term) || model.displayName?.toLowerCase().includes(term))
  const currentValue = switching ? undefined : native ? selected.modelId : effective
  const version = profile?.observedProgram ?? profile?.verified
  const subtitle = native ? version ? [version.version, version.name].filter(Boolean).join(' · ') : '本机 Agent'
    : connection ? (connection.gateway ? 'Magpie' : providers[connection.provider].label) : undefined
  const navigateAfterClose = (action: () => void) => { afterClose.current = action; setOpen(false) }

  return <Popover open={open} onOpenChange={value => {
    if (saving) return
    if (value) {
      afterClose.current = undefined; setBrowsedKey(undefined); setBrowsedEffort(undefined); setQuery(''); setError('')
      if (selected.executionBackend.kind !== 'mastra-model') setRevision(n => n + 1)
    }
    setOpen(value)
  }} onOpenChangeComplete={value => {
    if (value) return
    const action = afterClose.current
    afterClose.current = undefined
    if (action && trigger.current?.getClientRects().length) action()
  }}>
    <PopoverTrigger render={<Button ref={trigger} variant="ghost" size="sm" className="chat-model-trigger group min-w-0 gap-1.5"
      aria-label="选择模型" title={pending ? '下一轮：' + pendingLabel : currentLabel} />}>
      <SourceIcon backend={selected.executionBackend} profile={selectedProfile} connection={selectedConnection} />
      {pending && <span className="shrink-0 text-muted-foreground">下一轮</span>}
      <span className="chat-model-name truncate">{currentLabel}</span>
      {selected.effort && selected.effort !== 'auto' && <span className="chat-model-effort shrink-0 text-muted-foreground">· {effortNames[selected.effort] ?? selected.effort}</span>}
      <ChevronDownIcon className="size-3 shrink-0 text-muted-foreground transition-transform group-data-popup-open:rotate-180" />
    </PopoverTrigger>
    <PopoverContent align="end" sideOffset={6} initialFocus={search} aria-label="选择模型"
      className="chat-model-picker w-[min(23rem,calc(100vw-24px))] flex-row gap-0 overflow-hidden p-0">
      <div role="group" aria-label="服务商" className="flex w-12 shrink-0 flex-col gap-1 overflow-y-auto border-r border-border bg-muted/40 p-1.5">
        {sources.map(item => <Tooltip key={item.key}><TooltipTrigger delay={500} render={<Button variant="ghost" size="icon-sm"
          className="chat-model-source w-full shrink-0 aria-pressed:bg-accent" aria-label={item.label} aria-pressed={item.key === browsed?.key}
          disabled={saving} onClick={() => { setBrowsedKey(item.key); setBrowsedEffort(undefined); setQuery(''); search.current?.focus() }} />}>
          <SourceIcon backend={item.executionBackend} profile={profiles.find(p => item.executionBackend.kind !== 'mastra-model' && p.id === item.executionBackend.profileId)}
            connection={snapshot.connections.find(c => c.id === item.connectionId)} />
        </TooltipTrigger><TooltipContent side="right">{item.label}</TooltipContent></Tooltip>)}
        <Button variant="ghost" size="icon-sm" className="mt-auto w-full shrink-0" aria-label="管理服务商" title="管理服务商" disabled={saving}
          onClick={() => navigateAfterClose(onProviders)}><Plus /></Button>
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex shrink-0 items-center gap-1 px-3 pt-2.5">
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium" title={browsed?.label}>{browsed?.label ?? '选择服务商'}</div>
            {subtitle && <small className="block truncate text-muted-foreground">{subtitle}</small>}
          </div>
          <Button variant="ghost" size="icon-xs" aria-label="刷新模型" title="刷新模型" disabled={!canRefresh || loading || saving}
            onClick={() => setRevision(n => n + 1)}><RefreshCw className={loading ? 'spinner' : undefined} /></Button>
          <Button variant="ghost" size="icon-xs" aria-label="管理模型" title="管理员工模型" disabled={saving}
            onClick={() => navigateAfterClose(() => onConfigure(agent))}><Settings /></Button>
        </div>
        <div className="shrink-0 px-2 py-2"><Input className="h-6 py-0" ref={search} value={query} aria-label="搜索模型" placeholder="搜索模型"
          onChange={event => setQuery(event.target.value)} /></div>
        <div role="radiogroup" aria-label="模型" aria-busy={loading} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2">
          {filtered.map(model => <label key={model.value} className="chat-model-option">
            <input type="radio" name={radioName} className="absolute inset-0 m-0 size-full cursor-inherit opacity-0" checked={model.value === currentValue} disabled={disabled} onChange={() => selectModel(model.value)} />
            <span aria-hidden="true" className="chat-model-check">{model.value === currentValue && <Check />}</span>
            <span className="truncate" title={model.value || model.displayName}>{model.displayName || model.value}</span>
          </label>)}
          {!filtered.length && !loading && <p className="px-2 py-3 text-xs text-muted-foreground">{term ? '没有匹配的模型' : sources.length ? '此服务商暂无可用模型' : '还没有可用的服务商'}</p>}
        </div>
        {efforts.length > 0 && <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border px-3 py-2">
          <span className="text-muted-foreground">强度</span><SelectField aria-label="推理强度" size="sm" className="max-w-32" value={effort} disabled={disabled}
            options={efforts.map(value => ({ value, label: effortNames[value] ?? (value || '默认') }))}
            onValueChange={value => {
              if (!efforts.includes(value) || value === effort) return
              if (switching) setBrowsedEffort(value)
              else void save({ ...committed, ...composerEffortPatch(committed, value) })
            }} />
        </div>}
        {locked && !saving && <p className="px-3 py-2 text-xs text-muted-foreground">请先完成当前配置操作。</p>}
        {error && <ErrorToast>{error}</ErrorToast>}
      </div>
    </PopoverContent>
  </Popover>
}
