/*
 * [OUTPUT]: 浏览器打开与配置使用同尺寸图标按钮，启停授权单独控制。
 * [OUTPUT]: 统一管理三种浏览器和检索服务，暂不可用时保留原默认选择。
 * [OUTPUT]: 页面布局复用settings-layout，标题/分组留白与卡片/设置行统一，原业务回调保持。
 * [INPUT]: Independent retrieval settings, current provider presets and versioned desktop API.
 * [OUTPUT]: Default/service controls follow verified availability; dialog tests the current unsaved key, with all test feedback in Sonner.
 * [POS]: Settings / configuration / web retrieval; no business data-source forms or bindings.
 * [PROTOCOL]: Update Header and parent .folder.md on change.
 */
import { SettingsLayout, SettingsSection, SettingsCard, SettingsHelp, SettingsRow } from './settings-layout'
import { WebBrowserSettingsDialog } from './web-browser-settings'
import { useContext, useId, useRef, useState } from 'react'
import deepseekIcon from '@lobehub/icons-static-svg/icons/deepseek.svg'
import { notify as toast } from '@boai/ui/sonner'
import type { DesktopApi } from '@boai/shared/ipc'
import { browserToolNames, type BrowserTool, isSelectableSearchService, searchProviderPresets, webBrowserSchema, type WebBrowser, type SearchProviderId, type WebSearchServiceConfig } from '@boai/shared/domain/web-search'
import { useWebSearchSettings } from '@/hooks/use-web-search'
import { ErrorToast, GuardContext, showErrorToast, useDirty, useMutation } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { SelectField } from '@/components/ui/select-field'
import { Dialog } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group'
import { Switch } from '@/components/ui/switch'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Popover, PopoverContent, PopoverTitle, PopoverDescription } from '@/components/ui/popover'
import { Check, Eye, EyeOff, Search, Pencil, Key, LoaderCircle, MoreHorizontal, Settings, Trash2 } from '@/components/icons'
import { ConnectionDialogLayout, ConnectionForm, ConnectionSettingRow } from './connection-layout'
import { ConnectionIllustration } from './connection-illustration'

type EditTarget = { provider: SearchProviderId; service?: WebSearchServiceConfig; credential: string }
const browserHints: Record<WebBrowser, string> = {
  embedded: '允许员工使用应用内浏览器和已有登录状态。关闭后仍可手动浏览。',
  'agent-browser': '允许员工使用独立浏览器浏览网页、操作页面和截图。',
  'browser-viewer': '允许员工通过 agent-browser 命令行操作独立浏览器。',
}
type SearchPreset = typeof searchProviderPresets[number]

export function WebSearchSettingsPage({ api, active }: { api: DesktopApi; active: boolean }) {
  const { settings, failed, refresh, accept } = useWebSearchSettings(api, active)
  const mutation = useMutation(), [editing, setEditing] = useState<EditTarget>()
  const [browser, setBrowser] = useState<BrowserTool>()
  const setBrowserAccess = (provider: WebBrowser, enabled: boolean) => void mutation.run(async () => {
    if (!settings || !active) return
    try {
      accept(await api.request('setWebSearchBrowser', { provider, enabled, expectedRevision: settings.revision }))
    } catch (error) {
      await refresh()
      throw error
    }
  })
  const services = settings?.services.filter(isSelectableSearchService) ?? []
  const preferredServiceId = settings?.default.mode === 'service' ? settings.default.serviceId : undefined
  const defaultValue = preferredServiceId ?? 'browser'
  const options = [
    { value: 'browser', label: settings?.browserEnabled === false ? 'BOAI 浏览器（已停用）' : 'BOAI 浏览器', disabled: settings?.browserEnabled === false },
    ...services.map(service => ({ value: service.id, label: service.name, disabled: false })),
  ]
  // A temporary outage or an unopened credential store must not overwrite the user's preference.
  if (preferredServiceId && !services.some(service => service.id === preferredServiceId)) {
    const name = settings?.services.find(service => service.id === preferredServiceId)?.name ?? '原检索服务'
    options.push({ value: preferredServiceId, label: name + '（不可用）', disabled: true })
  }
  const configure = (provider: SearchProviderId, service?: WebSearchServiceConfig) => void mutation.run(async () => {
    const credential = service ? await api.request('getWebSearchCredential', { id: service.id, expectedRevision: service.revision }) : ''
    setEditing({ provider, service, credential })
  })
  return <SettingsLayout title="网页检索" aria-label="网页检索设置" className="connection-settings">
    <ErrorToast>{mutation.error}</ErrorToast>
    <SettingsSection first title="员工默认设置">
      <Card className="gap-0 px-5 py-0"><div className="connection-fields">
        <ConnectionSettingRow label="默认检索方式" icon={<Search />} hint="员工未单独设置时使用。独立浏览器通过工具调用，使用各自的登录状态。"><SelectField className="w-56 max-w-full justify-self-end" aria-label="默认检索方式" value={defaultValue} disabled={!settings || mutation.busy || !active} options={options} onValueChange={value => { void mutation.run(async () => { await api.request('saveWebSearchDefault', { expectedRevision: settings!.revision, default: value === 'browser' ? { mode: 'browser' } : { mode: 'service', serviceId: value } }); await refresh() }) }} /></ConnectionSettingRow>
      </div></Card>
    </SettingsSection>
    <SettingsSection title="浏览器">
      <SettingsCard>
        {webBrowserSchema.options.map(provider => {
          const name = provider === 'embedded' ? 'BOAI 浏览器' : browserToolNames[provider]
          const enabled = provider === 'embedded' ? settings?.browserEnabled : settings?.enabledBrowserTools?.includes(provider)
          return <SettingsRow key={provider} data-web-browser={provider}>
            <div className="flex min-w-0 items-center gap-1 font-medium">
              <label htmlFor={`web-browser-${provider}`}>{name}</label>
              <SettingsHelp label={name + '说明'}>{browserHints[provider]}</SettingsHelp>
            </div>
            <div className="appearance-row-controls">
              {provider === 'embedded'
                ? <Tooltip>
                  <TooltipTrigger delay={500} render={<Button variant="ghost" size="icon-sm" aria-label="打开 BOAI 浏览器" disabled={mutation.busy || !active}
                    onClick={() => void mutation.run(async () => { await api.request('openBrowser', {}) })} />}>
                    <i aria-hidden="true" className="app-icon i-carbon-launch" />
                  </TooltipTrigger>
                  <TooltipContent>打开 BOAI 浏览器</TooltipContent>
                </Tooltip>
                : <Button variant="ghost" size="icon-sm" aria-label={`配置 ${name}`} disabled={!active} onClick={() => setBrowser(provider)}><Settings /></Button>}
              <Switch id={`web-browser-${provider}`} aria-label={name} checked={!!enabled} disabled={!settings || mutation.busy || !active}
                onCheckedChange={value => setBrowserAccess(provider, value)} />
            </div>
          </SettingsRow>
        })}
      </SettingsCard>
    </SettingsSection>
    {browser && active && <WebBrowserSettingsDialog api={api} provider={browser} onClose={() => setBrowser(undefined)} />}
    <SettingsSection title={<>检索服务<SettingsHelp label="检索密钥说明">密钥保存在本机，不会显示在聊天消息中。</SettingsHelp></>}>
      <Card className="connection-rows soft-divide-y gap-0 p-0">
        {searchProviderPresets.flatMap(provider => {
          const services = settings?.services.filter(service => service.provider === provider.id) ?? []
          const rows: (WebSearchServiceConfig | undefined)[] = services.length ? services : [undefined]
          return rows.map(service => <SearchServiceRow key={service?.id ?? provider.id} provider={provider} service={service} api={api} disabled={mutation.busy || !settings || !active} onConfigure={() => configure(provider.id, service)} onChanged={refresh} />)
        })}
      </Card>
    </SettingsSection>
    {failed && <Button variant="ghost" size="sm" onClick={() => void refresh()}>重新读取</Button>}
    {editing && active && <SearchServiceEditor key={editing.service?.id ?? editing.provider} api={api} target={editing} onClose={() => setEditing(undefined)} onSaved={refresh} />}
  </SettingsLayout>
}

function SearchServiceRow({ provider, service, api, disabled, onConfigure, onChanged }: { provider: SearchPreset; service?: WebSearchServiceConfig; api: DesktopApi; disabled: boolean; onConfigure(): void; onChanged(): Promise<void> }) {
  const mutation = useMutation(), menuAnchor = useRef<HTMLButtonElement>(null)
  const [removing, setRemoving] = useState(false)
  const working = disabled || mutation.busy, name = service?.name ?? provider.name
  const ready = !!service && isSelectableSearchService(service)
  const status = !service ? '未配置' : !service.enabled ? '已停用' : !ready ? '待配置密钥' : '已配置'
  const testService = () => void mutation.run(async () => {
    if (!service) return
    const result = await api.request('testWebSearchService', { id: service.id, expectedRevision: service.revision })
    await onChanged()
    if (result.test?.status === 'failed') throw new Error(result.test.message)
    if (result.test?.status === 'success') toast.success(result.test.message)
  })
  return <div className="connection-row" data-search-provider={provider.id}>
    <ErrorToast>{mutation.error}</ErrorToast>
    <span className="connection-provider-icon" aria-hidden="true"><img alt="" className="size-6 dark:invert" src={deepseekIcon} /></span>
    <div className="connection-row-body">
      <div className="connection-row-title">
        <strong title={name}>{name}</strong><span className="connection-state" data-ready={ready}>{status}</span>
      </div>
      <p className="connection-row-description">{provider.description}</p>
    </div>
    {service ? <>
      <Switch aria-label={`启用 ${name} 服务`} checked={service.enabled} disabled={working} onCheckedChange={enabled => { void mutation.run(async () => { await api.request('saveWebSearchService', { id: service.id, expectedRevision: service.revision, provider: service.provider, name: service.name, enabled }); await onChanged() }) }} />
      <DropdownMenu><DropdownMenuTrigger render={<Button ref={menuAnchor} variant="ghost" size="icon" disabled={working} aria-label={`管理 ${name}`} />}><MoreHorizontal /></DropdownMenuTrigger>
        <DropdownMenuContent align="end" finalFocus={removing ? false : undefined}>
          <DropdownMenuItem onClick={() => requestAnimationFrame(onConfigure)}><Pencil />编辑配置</DropdownMenuItem>
          <DropdownMenuItem disabled={!ready} onClick={testService}><Check />测试连接</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => setRemoving(true)}><Trash2 />移除</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Popover open={removing} onOpenChange={open => { if (!working) setRemoving(open) }}><PopoverContent anchor={menuAnchor} align="end" finalFocus={menuAnchor}>
        <PopoverTitle>移除“{name}”？</PopoverTitle><PopoverDescription>使用此服务的员工将显示服务不可用。</PopoverDescription>
        <div className="button-row justify-end"><Button variant="secondary" size="sm" disabled={working} onClick={() => setRemoving(false)}>取消</Button><Button variant="destructive" size="sm" disabled={working} onClick={() => { void mutation.run(async () => { await api.request('removeWebSearchService', { id: service.id, expectedRevision: service.revision }); setRemoving(false); await onChanged() }) }}>确认移除</Button></div>
      </PopoverContent></Popover>
    </> : <Button variant="secondary" disabled={working} onClick={onConfigure}>配置</Button>}
  </div>
}

function SearchServiceEditor({ api, target, onClose, onSaved }: { api: DesktopApi; target: EditTarget; onClose(): void; onSaved(): Promise<void> }) {
  const provider = searchProviderPresets.find(item => item.id === target.provider)!, mutation = useMutation(), guard = useContext(GuardContext), fieldId = useId()
  const nameInput = useRef<HTMLInputElement>(null)
  const [id] = useState(() => target.service?.id ?? crypto.randomUUID())
  const [name, setName] = useState(target.service?.name ?? provider.name), [enabled, setEnabled] = useState(target.service?.enabled ?? true), [credential, setCredential] = useState(target.credential), [visible, setVisible] = useState(false)
  const [testing, setTesting] = useState(false)
  const resetDirty = useDirty({ name, enabled, credential })
  const close = () => { if (!mutation.busy) guard.navigate(onClose, { resetOnDiscard: false }) }
  const testDraft = () => {
    if (mutation.busy || provider.id !== 'deepseek') return
    if (!credential.trim()) { showErrorToast('请填写 API Key 后测试连接'); return }
    const input = { provider: provider.id, credential: credential.trim() }
    void mutation.run(async () => {
      setTesting(true)
      try {
        const result = await api.request('testWebSearchServiceDraft', input)
        toast.success(result.message)
      } finally { setTesting(false) }
    })
  }
  return <Dialog open onOpenChange={open => { if (!open) close() }}><ConnectionDialogLayout choosing={false} label="配置网页检索" title={`连接 ${provider.name}`} illustration={<ConnectionIllustration configuring />} closeLabel="关闭网页检索配置" working={mutation.busy} onClose={close} finalFocus={undefined} initialFocus={nameInput}>
    <ErrorToast>{mutation.error}</ErrorToast>
    <ConnectionForm noValidate disabled={mutation.busy} onSubmit={event => {
      event.preventDefault()
      if (mutation.busy) return
      if (!name.trim()) { showErrorToast('请填写连接名称'); return }
      void mutation.run(async () => {
        await api.request('saveWebSearchService', { id, expectedRevision: target.service?.revision ?? 0, provider: provider.id, name: name.trim(), enabled, credential: credential.trim() })
        resetDirty(); await onSaved(); guard.saved(onClose)
      })
    }} footer={<div className="connection-editor-actions"><Button type="button" variant="outline" aria-busy={testing} disabled={mutation.busy} onClick={testDraft}>{testing && <LoaderCircle size={14} className="spinner" />}测试</Button><Button type="submit" disabled={mutation.busy} aria-busy={mutation.busy && !testing}>保存连接</Button></div>}>
      <ConnectionSettingRow label="连接名称" htmlFor={`${fieldId}-name`} icon={<Pencil />}><Input id={`${fieldId}-name`} ref={nameInput} required maxLength={100} value={name} onChange={event => setName(event.target.value)} placeholder="为这个连接起个名字" /></ConnectionSettingRow>
      <ConnectionSettingRow label="API Key" icon={<Key />} htmlFor={`${fieldId}-key`} hint="由网页检索服务独立保存。"><div className="connection-setting-control"><InputGroup><InputGroupInput id={`${fieldId}-key`} aria-label={`${provider.name} API Key`} type={visible ? 'text' : 'password'} autoComplete="off" spellCheck={false} value={credential} onChange={event => setCredential(event.target.value)} placeholder="输入 API Key" /><InputGroupAddon align="inline-end" className="pr-2.5 has-[>button]:mr-0"><InputGroupButton size="icon-xs" className="connection-key-visibility" aria-label={visible ? '隐藏 API Key' : '显示 API Key'} aria-pressed={visible} onClick={() => setVisible(value => !value)}>{visible ? <EyeOff /> : <Eye />}</InputGroupButton></InputGroupAddon></InputGroup></div></ConnectionSettingRow>
      <ConnectionSettingRow label="启用服务" icon={<Search />}><Switch checked={enabled} onCheckedChange={setEnabled} /></ConnectionSettingRow>
    </ConnectionForm>
  </ConnectionDialogLayout></Dialog>
}
