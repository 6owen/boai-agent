/*
 * [OUTPUT]: Composer 模型选择用单个 Carbon Model Alt 图标触发，悬停提示显示当前模型。
 * [OUTPUT]: Codex明确网关来源固定Responses/原模型与连接revision，进程私有provider与凭据环境；原生来源选项和非模型能力保持。
 * [OUTPUT]: 当前所选服务商的Magpie三协议目录沿保存版本读取，模型展示名与推理原值来自结构化目录。
 * [OUTPUT]: 操作/加载/校验错误统一Sonner，页面不插入报错DOM；重试/核对等操作保持独立可用。
 * [INPUT]: 当前员工、原连接快照、原生目录和已提交配置保存回调。
 * [OUTPUT]: 服务商、模型与推理菜单；保留目录顺序，管理入口在关闭动画完成后跳转通讯录。
 * [POS]: Composer轻量模型菜单；交互参考Craft ComposerModelMenu（22c9f041），使用BOAI组件。
 * [PROTOCOL]: 变化同步Header与所属.folder.md。
 */
import { ErrorToast } from '@/components/common/error-feedback'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChatModelSelection, DigitalAgent, LaunchProfile, Snapshot } from '@boai/shared/domain'
import type { DesktopApi } from '@boai/shared/ipc'
import { chatModelForAgent, chatSelection } from '@boai/shared/domain'
import { errorText } from '@/components/common'
import { ModelAlt, RefreshCw, Settings } from '@/components/icons'
import { ChatComposerSelect } from '@/components/ui/chat-composer'
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { composerEffortPatch, composerEfforts, composerModelPatch, composerSourceKey, composerSources, effortNames, type ComposerModel } from '../composer-model-state'
import type { ComposerAgentSaveResult } from './composer-toolbar'

export function ComposerModelMenu({ api, agent, snapshot, locked, onSave, onConfigure }: {
  api: DesktopApi; agent: DigitalAgent; snapshot: Snapshot; locked: boolean;
  onSave(agent: DigitalAgent, selection: ChatModelSelection): Promise<ComposerAgentSaveResult>; onConfigure(agent: DigitalAgent): void
}) {
  const [open, setOpen] = useState(false), [profiles, setProfiles] = useState<LaunchProfile[]>([])
  const [catalog, setCatalog] = useState<{ source: string; revision: number; models: ComposerModel[] }>(), [loading, setLoading] = useState(false), [saving, setSaving] = useState(false)
  const [error, setError] = useState(''), [revision, setRevision] = useState(0)
  const pending = snapshot.pendingAgentModels?.[agent.id]
  const committed = useMemo(() => pending ? chatModelForAgent(agent, pending) : agent, [agent, pending])
  const [sourceOpen, setSourceOpen] = useState(false)
  const [browsedKey, setBrowsedKey] = useState<string>()
  const selected = chatSelection(committed)
  const selectedKey = composerSourceKey(selected)
  const sources = composerSources(agent, snapshot.connections, profiles)
  const browsed = sources.find(item => item.key === (browsedKey ?? selectedKey))
  const switching = !!browsed && browsed.key !== selectedKey
  const choice = switching ? { executionBackend: browsed.executionBackend, connectionId: browsed.connectionId, modelId: '', effort: '' } : selected
  const preview = switching ? chatModelForAgent(agent, choice) : committed
  const flight = useRef(false), alive = useRef(true)
  const trigger = useRef<HTMLButtonElement>(null), pendingConfigure = useRef(false)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  useEffect(() => { setError('') }, [agent.id, agent.configVersion])
  const backend = choice.executionBackend, native = backend.kind !== 'mastra-model'
  const profileId = native ? backend.profileId : ''
  const connection = snapshot.connections.find(item => item.id === choice.connectionId)
  const profile = profiles.find(item => item.id === profileId)
  const localCatalog = native && !choice.connectionId && !!profile && !profile.disabled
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
    void request.then(value => { if (current) { setCatalog({ source, revision, models: value }); setLoading(false) } }, failure => { if (current) { setError(errorText(failure)); setLoading(false) } })
    return () => { current = false }
  }, [api, open, source, revision])
  const effective = choice.modelId || connection?.defaultModel || ''
  const currentLabel = selected.modelId || snapshot.connections.find(item => item.id === selected.connectionId)?.defaultModel || (selected.executionBackend.kind === 'mastra-model' ? '选择模型' : '本机默认模型')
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
  const options = native ? [{ value: '', displayName: connection?.gateway ? '使用网关连接默认模型' : '使用本机 Agent 默认模型' }, ...models] : models
  const canRefresh = localCatalog || !!connection
  const efforts = composerEfforts(preview, connection, models)
  const effort = choice.effort || (native ? '' : 'auto')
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
    if (switching && selected.effort && levels.includes(selected.effort)) Object.assign(next, composerEffortPatch(next, selected.effort))
    else if (!native && next.thinkingLevel && !levels.includes(next.thinkingLevel)) next.thinkingLevel = 'auto'
    void save(next)
  }
  return <DropdownMenu open={open} onOpenChange={value => { if (!saving) { if (value) { pendingConfigure.current = false; setBrowsedKey(undefined); setError(''); if (native) setRevision(n => n + 1) } setOpen(value) } }} onOpenChangeComplete={value => {
    if (value || !pendingConfigure.current) return
    pendingConfigure.current = false
    if (!trigger.current?.getClientRects().length) return
    trigger.current.focus({ preventScroll: true }); onConfigure(agent)
  }}>
    {pending && <span className="max-w-36 truncate text-xs text-muted-foreground" title={pendingLabel}>下一轮 · {pendingLabel}</span>}
    <DropdownMenuTrigger render={<ChatComposerSelect ref={trigger} kind="model" size="icon-sm" round aria-label="选择模型" title={pending ? '下一轮：' + pendingLabel : currentLabel} />}>
      <ModelAlt />
    </DropdownMenuTrigger>
    <DropdownMenuContent side="top" align="end" sideOffset={8} className="chat-composer-menu w-[220px] max-w-[calc(100vw-32px)]" aria-label="选择模型">
      <DropdownMenuSub open={sourceOpen} onOpenChange={setSourceOpen}>
        <DropdownMenuSubTrigger aria-label="切换服务商"><span className="min-w-0 flex-1 truncate">{browsed?.label ?? '选择服务商'}</span></DropdownMenuSubTrigger>
        <DropdownMenuSubContent aria-label="服务商" className="max-h-64 max-w-72 overflow-y-auto">
          {sources.map(item => <DropdownMenuItem key={item.key} closeOnClick={false} disabled={saving} onClick={() => { setBrowsedKey(item.key); setSourceOpen(false) }}>{item.label}</DropdownMenuItem>)}
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuRadioGroup value={switching ? null : native ? selected.modelId : effective} onValueChange={selectModel} className="max-h-64 overflow-y-auto">
          {options.map(model => <DropdownMenuRadioItem key={model.value} value={model.value} disabled={disabled} closeOnClick={false}><span className="min-w-0 truncate" title={model.displayName ?? model.value}>{model.displayName ?? model.value}</span></DropdownMenuRadioItem>)}
        </DropdownMenuRadioGroup>
      </DropdownMenuGroup>
      {!loading && !models.length && <p className="px-3 py-2 text-xs text-muted-foreground">尚无可用模型目录，可在员工设置中填写模型。</p>}
      {!switching && efforts.length > 0 && <><DropdownMenuSeparator /><DropdownMenuSub><DropdownMenuSubTrigger disabled={disabled}><span className="flex-1">推理强度</span><span className="text-muted-foreground">{effortNames[effort] ?? (effort || '默认')}</span></DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="w-40" aria-label="推理强度"><DropdownMenuRadioGroup value={effort} onValueChange={value => { if (efforts.includes(value) && value !== effort) void save({ ...committed, ...composerEffortPatch(committed, value) }) }}>{efforts.map(value => <DropdownMenuRadioItem key={value} value={value} closeOnClick={false}>{effortNames[value] ?? (value || '默认')}</DropdownMenuRadioItem>)}</DropdownMenuRadioGroup></DropdownMenuSubContent>
      </DropdownMenuSub></>}
      <DropdownMenuSeparator />
      <DropdownMenuItem closeOnClick={false} disabled={!canRefresh || loading || saving} onClick={() => setRevision(value => value + 1)}><RefreshCw />刷新模型</DropdownMenuItem>
      <DropdownMenuItem disabled={saving} onClick={() => { pendingConfigure.current = true; setOpen(false) }}><Settings />管理模型</DropdownMenuItem>
      {locked && !saving && <p className="px-3 py-2 text-xs text-muted-foreground">请先完成当前配置操作。</p>}
      {error && <ErrorToast>{error}</ErrorToast>}
    </DropdownMenuContent>
  </DropdownMenu>
}
