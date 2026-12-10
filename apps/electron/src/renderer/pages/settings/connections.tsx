/*
 * [INPUT]: 模型连接、服务商预设、DesktopApi 和已有连接的凭据。
 * [OUTPUT]: 服务商列表及共用的 API 配置表单，按当前草稿测试与保存，编辑已有连接时校验 revision。
 * [POS]: 设置 → 服务商的模型连接分区。
 */
import { SettingsSection } from './settings-layout'
import { showErrorToast } from '@/components/common/error-feedback'
import { notify as toast } from '@boai/ui/sonner'
import { useContext, useEffect, useId, useRef, useState, type RefObject } from 'react'
import { connectionPreset, connectionPresetId, presets, ProviderIcon, providers } from '@/components/connection-provider-icon'
import { SelectField } from '@/components/ui/select-field'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Field as UiField, FieldLabel } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ArrowLeft, Check, ChevronRight, Cpu, Eye, EyeOff, InfoIcon, Key, LoaderCircle, MoreHorizontal, Pencil, Plus, ShieldCheck, Sparkles, Trash2 } from '@/components/icons/index'
import type { Connection, ConnectionInput, ConnectionPresetId, Provider } from '@boai/shared/domain'
import { unsupportedRequestMessage, type DesktopApi } from '@boai/shared/ipc'
import { errorText, GuardContext, useDirty, useMutation } from '@/components/common/index'
import { ConnectionModelPicker } from './connection-model-picker'
import { ConnectionIllustration } from './connection-illustration'
import { ConnectionDialogLayout, ConnectionForm, ConnectionSettingRow } from './connection-layout'
import { GatewayConnectionFields } from './gateway-connection-fields'
import { ConnectionProviderSelect } from './connection-provider-select'

export function ConnectionSettings({ connections, api, refresh, onAdd, addButton }: { connections: Connection[]; api: DesktopApi; refresh: () => Promise<void>; onAdd(): void; addButton: RefObject<HTMLButtonElement | null> }) {
  const [editing, setEditing] = useState<{ connection: Connection; apiKey: string } | null>(null)
  const { busy, run } = useMutation()

  const editConnection = (connection: Connection) => void run(async () => {
    const apiKey = await api.request('getConnectionApiKey', { id: connection.id })
    setEditing({ connection, apiKey })
  })

  const testConnection = (connection: Connection) => void run(async () => {
    await api.request('testConnection', { id: connection.id })
    toast.success('连接测试成功')
  })

  return <>
    <SettingsSection first title="模型连接" className="connection-settings" actions={<Button ref={addButton} variant="secondary" disabled={busy} onClick={onAdd}><Plus />添加连接</Button>}>
    <Card className="connection-rows soft-divide-y gap-0 p-0">
      {connections.length ? connections.map(connection => {
        const preset = connectionPreset(connection)
        return <div className="connection-row" key={connection.id}>
          <ProviderIcon preset={preset} />
          <div className="connection-row-body">
            <div className="connection-row-title"><strong title={connection.name}>{connection.name}</strong></div>
            <p className="connection-row-description">{preset.label}<span aria-hidden="true"> · </span>{connection.defaultModel}</p>
            {connection.baseUrl && <p className="connection-endpoint" title={connection.baseUrl}>{connection.baseUrl}</p>}
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon" disabled={busy} aria-label={`管理 ${connection.name}`} />}><MoreHorizontal /></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => requestAnimationFrame(() => editConnection(connection))}><Pencil />编辑连接</DropdownMenuItem>
              <DropdownMenuItem onClick={() => testConnection(connection)}><Check />测试连接</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={() => { void run(async () => { await api.request('deleteConnection', { id: connection.id }); await refresh() }) }}><Trash2 />删除连接</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      }) : <div className="connections-empty"><span className="connection-empty-icon"><Sparkles size={26} /></span><h3>连接你的第一个模型</h3><p>选择模型服务，填写连接信息，即可开始与员工协作。</p></div>}
    </Card>
    <p className="connection-footnote"><ShieldCheck size={14} />密钥保存在本机，不会显示在聊天消息中。</p>
    </SettingsSection>
    {editing && <ConnectionEditor key={editing.connection.id} connection={editing.connection} initialApiKey={editing.apiKey} api={api} onSaved={refresh} onCancel={() => setEditing(null)} finalFocus={addButton} />}
  </>
}

export function ConnectionEditor({ connection, presetId: startingPreset = 'openai-compatible', initialApiKey = '', api, onSaved, onCancel, finalFocus, inline, onWorking }: {
  connection?: Connection; presetId?: ConnectionPresetId; initialApiKey?: string; api: DesktopApi
  onSaved(): Promise<void>; onCancel(): void; finalFocus?: RefObject<HTMLButtonElement | null>; inline?: boolean; onWorking?(busy: boolean): void
}) {
  const [draft, setDraft] = useState(() => {
    const preset = presets[startingPreset]
    const initial: ConnectionInput = connection
      ? { id: connection.id, expectedRevision: connection.revision ?? 1, providerPreset: connectionPresetId(connection), gateway: connection.gateway, name: connection.name, provider: connection.provider, baseUrl: connection.baseUrl, defaultModel: connection.defaultModel, apiKey: initialApiKey, api: connection.api ?? 'chat' }
      : { name: startingPreset === 'openai-compatible' ? '' : preset.label, providerPreset: startingPreset, provider: preset.provider, baseUrl: preset.baseUrl, gateway: preset.gateway, api: preset.api ?? 'chat', defaultModel: '', apiKey: '' }
    return { form: initial, baseline: initial }
  })
  const { form, baseline } = draft
  const [choosing, setChoosing] = useState(false)
  const [showKey, setShowKey] = useState(false)
  const [testing, setTesting] = useState(false)
  const { busy, run } = useMutation()
  const guard = useContext(GuardContext)
  const editor = useRef<HTMLFormElement>(null), testInFlight = useRef(false)
  const fieldId = useId(), keyId = `${fieldId}-key`, nameInput = useRef<HTMLInputElement>(null)
  const compatible = form.provider === 'openai-compatible'
  const working = busy || testing
  useEffect(() => { onWorking?.(working); return () => onWorking?.(false) }, [onWorking, working])
  // Service defaults are the starting point; only differences from that draft are edits.
  useDirty(JSON.stringify(form) !== JSON.stringify(baseline))
  const set = <K extends keyof ConnectionInput>(key: K, value: ConnectionInput[K]) => setDraft(current => ({ ...current, form: { ...current.form, [key]: value } }))
  const validateDraft = () => {
    const message = !form.name.trim() ? '请填写连接名称'
      : compatible && !form.baseUrl.trim() ? '请填写接口地址 Base URL'
      : editor.current?.querySelector<HTMLInputElement>('input[type="url"]')?.validity.typeMismatch ? '请填写有效的接口地址 Base URL'
      : !form.defaultModel.trim() ? '请选择或填写默认模型'
      : ''
    if (message) showErrorToast(message)
    return !message
  }
  const testDraft = async () => {
    if (busy || testInFlight.current || !validateDraft()) return
    testInFlight.current = true
    setTesting(true)
    try {
      await api.request('testConnectionDraft', { ...form, name: form.name.trim(), baseUrl: form.baseUrl.trim(), defaultModel: form.defaultModel.trim(), apiKey: form.apiKey?.trim() })
      toast.success('连接测试成功')
    } catch (cause) {
      const message = errorText(cause)
      showErrorToast(message === '无效请求。' ? unsupportedRequestMessage : message)
    } finally { testInFlight.current = false; setTesting(false) }
  }
  const close = () => {
    if (working) return
    guard.navigate(onCancel, { resetOnDiscard: false })
  }
  const back = () => guard.navigate(() => {
    setDraft(current => ({ ...current, form: current.baseline }))
    setShowKey(false)
    setChoosing(true)
  }, { resetOnDiscard: false })
  const presetId = form.providerPreset ?? connectionPresetId(form)
  const preset = presets[presetId]
  const selectPreset = (id: ConnectionPresetId, firstStep = false) => {
    const next = presets[id]
    setDraft(current => {
      const previous = firstStep ? current.baseline : current.form
      if (firstStep && connectionPresetId(previous) === id) return { ...current, form: previous }
      const keepName = previous.name.trim() && previous.name !== connectionPreset(previous).label
      const form: ConnectionInput = {
        id: previous.id, expectedRevision: previous.expectedRevision,
        name: keepName ? previous.name : next.label, providerPreset: id,
        provider: next.provider, baseUrl: firstStep && (id === 'openai' || id === 'anthropic') ? '' : next.baseUrl,
        api: next.api ?? 'chat', gateway: next.gateway, apiKey: '', defaultModel: '',
      }
      return { form, baseline: current.baseline }
    })
    setShowKey(false)
    setChoosing(false)
  }
  const fields = <ConnectionForm ref={editor} noValidate disabled={working} onSubmit={event => {
        event.preventDefault()
        if (working || testInFlight.current || !validateDraft()) return
        void run(async () => {
          const input = { ...form, name: form.name.trim(), baseUrl: form.baseUrl.trim(), defaultModel: form.defaultModel.trim(), apiKey: form.apiKey?.trim() }
          const saved = await api.request('saveConnection', input)
          await onSaved()
          const baseline = { ...input, id: saved.id, expectedRevision: saved.revision }
          setDraft({ form: baseline, baseline })
          guard.saved(onCancel)
        })
      }} footer={<>
        {connection && <Button type="button" variant="ghost" disabled={working} onClick={back}><ArrowLeft />更换服务</Button>}
        <div className="connection-editor-actions ml-auto">
          <Button type="button" variant="outline" className="relative" aria-label="测试" aria-busy={testing} disabled={working} onClick={() => { void testDraft() }}><span className={testing ? 'invisible' : undefined}>测试</span>{testing && <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true"><LoaderCircle className="spinner" /></span>}</Button>
          <Button type="submit" aria-busy={busy} disabled={working}>{busy && <LoaderCircle size={14} className="spinner" aria-hidden="true" />}保存连接</Button>
        </div>
      </>}>
        <ConnectionSettingRow label="连接名称" htmlFor={`${fieldId}-name`} icon={<Pencil />}>
          <Input id={`${fieldId}-name`} ref={nameInput} autoFocus={!inline} required value={form.name} onChange={event => set('name', event.target.value)} placeholder="为这个连接起个名字" />
        </ConnectionSettingRow>
        <div className="connection-provider-group">
          {connection && <ConnectionSettingRow label="服务商" htmlFor={`${fieldId}-provider`} icon={<Sparkles />}>
            <ConnectionProviderSelect id={`${fieldId}-provider`} value={presetId} disabled={working} onChange={id => { if (id !== presetId) selectPreset(id) }} />
          </ConnectionSettingRow>}
          <UiField orientation="horizontal" className="connection-setting-row connection-url-row grid">
            <div className="connection-setting-label">
              <FieldLabel htmlFor={`${fieldId}-url`}>{connection && <span className="connection-nested-line" aria-hidden="true" />}Base URL</FieldLabel>
              <Tooltip><TooltipTrigger render={<Button type="button" variant="ghost" size="icon-xs" aria-label="接口地址说明" />}><InfoIcon /></TooltipTrigger><TooltipContent>{form.gateway ? '填写 Magpie 根地址，例如 http://127.0.0.1:3425，无需添加 /v1。' : compatible ? '填写服务提供的完整 API 根地址，例如 https://api.openai.com/v1。' : '使用官方服务时留空；也可填写自定义 API 根地址。'}</TooltipContent></Tooltip>
            </div>
            <Input id={`${fieldId}-url`} aria-label="接口地址 Base URL" type="url" required={compatible} value={form.baseUrl} onChange={event => set('baseUrl', event.target.value)} placeholder={preset.placeholder ?? (compatible ? 'https://api.openai.com/v1' : '使用官方默认地址')} />
          </UiField>
        </div>
        {form.gateway && <GatewayConnectionFields api={api} baseUrl={form.baseUrl} gateway={form.gateway} disabled={working} onDiscover={baseUrl => { setDraft(current => ({ ...current, form: { ...current.form, baseUrl, apiKey: '', gateway: { ...current.form.gateway!, auth: 'local' } } })) }} onChange={gateway => { setDraft(current => ({ ...current, form: { ...current.form, gateway, provider: gateway.protocol === 'messages' ? 'anthropic' : 'openai-compatible', api: gateway.protocol === 'responses' ? 'responses' : 'chat' } })) }} />}
        {form.gateway?.auth !== 'local' && <ConnectionSettingRow label={form.gateway ? '网关密钥' : 'API Key'} htmlFor={keyId} icon={<Key />}>
          <div className="connection-setting-control">
            <InputGroup><InputGroupInput id={keyId} type={showKey ? 'text' : 'password'} autoComplete="off" spellCheck={false} value={form.apiKey} onChange={event => set('apiKey', event.target.value)} placeholder="输入 API Key" /><InputGroupAddon align="inline-end" className="pr-2.5 has-[>button]:mr-0"><InputGroupButton size="icon-xs" className="connection-key-visibility" aria-label={showKey ? '隐藏 API Key' : '显示 API Key'} aria-pressed={showKey} onClick={() => setShowKey(current => !current)}>{showKey ? <EyeOff /> : <Eye />}</InputGroupButton></InputGroupAddon></InputGroup>
          </div>
        </ConnectionSettingRow>}
        {compatible || form.gateway ? <ConnectionModelPicker api={api} draft={form} onChange={value => set('defaultModel', value)} /> : <ConnectionSettingRow label="默认模型 ID" htmlFor={`${fieldId}-model`} icon={<Cpu />} hint="填写服务提供商支持的模型 ID。"><Input id={`${fieldId}-model`} required value={form.defaultModel} onChange={event => set('defaultModel', event.target.value)} placeholder="输入模型 ID" /></ConnectionSettingRow>}
        {!form.gateway && form.provider !== 'anthropic' && <ConnectionSettingRow label="接口协议" htmlFor={`${fieldId}-api`}>
          <SelectField id={`${fieldId}-api`} value={form.api ?? 'chat'} onValueChange={selectedValue => set('api', selectedValue as 'chat' | 'responses')} options={[{ value: 'chat', label: 'Chat Completions' }, { value: 'responses', label: 'Responses' }]} />
        </ConnectionSettingRow>}
      </ConnectionForm>
  if (inline) return fields
  return <Dialog open onOpenChange={open => { if (!open) close() }}>
    <ConnectionDialogLayout choosing={choosing} label={connection ? '编辑连接' : '添加连接'} title={choosing ? '选择模型服务' : connection ? `连接 ${preset.label}` : '添加自定义服务商'}
      illustration={<ConnectionIllustration configuring={!choosing} />} working={working} onClose={close} closeLabel="关闭模型连接配置" finalFocus={finalFocus} initialFocus={nameInput}>
      {choosing ? <div className="connection-provider-options">
        {(Object.entries(providers) as [Provider, typeof providers[Provider]][]).map(([provider, details]) => <Button key={provider} variant="surface" size="content" className="connection-provider-option" onClick={() => selectPreset(provider, true)}><ProviderIcon preset={details} /><span><strong>{details.label}</strong><small>{details.description}</small></span><ChevronRight size={16} /></Button>)}
      </div> : fields}
    </ConnectionDialogLayout>
  </Dialog>
}
