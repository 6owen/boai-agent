import { useEffect, useRef, useState } from 'react'
import type { LaunchProfile, LaunchProfileInput } from '@boai/shared/domain'
import { localAgentProvider, localAgentSettingsKey, type LocalAgentPreferences, type LocalAgentPreferenceChange } from '@boai/shared/domain/local-configs'
import type { NativeAgentInfo } from '@boai/shared/domain/execution'
import type { DesktopApi } from '@boai/shared/ipc'
import { errorText, showErrorToast, useMutation } from '@/components/common'
import { RefreshCw } from '@/components/icons'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SelectField } from '@/components/ui/select-field'
import { Switch } from '@/components/ui/switch'
import { SettingsCard, SettingsRow, SettingsSection } from './settings-layout'

type Models = NonNullable<NativeAgentInfo['models']>
export function LocalAgentOptions({ api, program, profile, candidateId }: {
  api: DesktopApi; program: Omit<LaunchProfileInput, 'hostAccessAcknowledged'>; profile?: LaunchProfile; candidateId?: string
}) {
  const key = localAgentSettingsKey(program), provider = localAgentProvider(program)
  const [settings, setSettings] = useState<LocalAgentPreferences>()
  const [models, setModels] = useState<Models>()
  const [query, setQuery] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [loading, setLoading] = useState(false)
  const pending = useRef<{ id: string; request: Promise<Models> }>(undefined)
  const save = useMutation()
  useEffect(() => {
    let current = true
    void api.request('getLocalAgentPreferences', { key }).then(value => { if (current) setSettings(value) }, error => { if (current) showErrorToast(errorText(error)) })
    return () => { current = false }
  }, [api, key])
  useEffect(() => {
    if (!profile?.verified && !candidateId) return
    const id = JSON.stringify([profile?.id, profile?.verified?.checkedAt, candidateId, attempt])
    if (pending.current?.id !== id) pending.current = { id, request: candidateId
      ? api.request('getDetectedAgentModels', { candidateId })
      : api.request('getLaunchProfileModelCatalog', { id: profile!.id, includeHidden: true }) }
    let current = true
    setLoading(true)
    void pending.current.request.then(items => { if (current) setModels(items) }, error => {
      if (current) { setModels(undefined); showErrorToast(errorText(error)) }
    }).finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [api, profile?.id, profile?.verified?.checkedAt, candidateId, attempt])
  const change = (value: LocalAgentPreferenceChange) => void save.run(async () => setSettings(await api.request('changeLocalAgentPreferences', { key, change: value })))
  const hidden = new Set(settings?.hiddenModels), visibleCount = models?.filter(model => !hidden.has(model.value)).length ?? 0
  const needle = query.trim().toLowerCase()
  return <>
    {(provider === 'claude' || provider === 'pi') && <SettingsSection title="缓存"><SettingsCard>
      <SettingsRow><div>提示缓存<small className="block text-muted-foreground">Claude 和 Pi 在两轮之间保留上下文的时间</small></div>
        <SelectField aria-label="提示缓存" value={settings?.promptCacheTtl ?? 'default'} disabled={!settings || save.busy}
          options={[{ value: 'default', label: '提供商默认值' }, { value: '1h', label: '1 小时' }]} onValueChange={value => change({ kind: 'ttl', value: value === '1h' ? '1h' : 'default' })} /></SettingsRow>
      <SettingsRow><div>在缓存过期前压缩<small className="block text-muted-foreground">使用 1 小时缓存且上下文达到 10 万 token 时，空闲 54 分钟后请求压缩。</small></div>
        <Switch aria-label="在缓存过期前压缩" checked={settings?.compactBeforeExpiry ?? true} disabled={!settings || save.busy}
          onCheckedChange={value => change({ kind: 'compact', value })} /></SettingsRow>
    </SettingsCard></SettingsSection>}
    <SettingsSection title={<span className="flex flex-wrap items-baseline gap-x-2">模型
      {!!models?.length && settings && <small className="text-ui-caption font-normal text-muted-foreground">{models.length} 个模型中有 {visibleCount} 个显示在模型选择器中</small>}
    </span>} actions={<div className="flex shrink-0 items-center gap-1">
      <Tooltip><TooltipTrigger delay={500} render={<Button size="icon-sm" variant="ghost" aria-label="刷新模型"
        disabled={loading || (!candidateId && !profile?.verified)} onClick={() => setAttempt(n => n + 1)} />}>
        <RefreshCw className={loading ? 'spinner' : undefined} />
      </TooltipTrigger><TooltipContent>刷新模型</TooltipContent></Tooltip>
      {!!models?.length && <Button size="sm" variant="ghost" disabled={!settings || save.busy}
        onClick={() => change({ kind: 'models', models: models.map(m => m.value), visible: !visibleCount })}>{visibleCount ? '全部隐藏' : '全部显示'}</Button>}
    </div>}>
      {models?.length ? <>
        <Input aria-label="搜索模型" placeholder="搜索模型" value={query} onChange={event => setQuery(event.target.value)} className="mb-2" />
        <SettingsCard>{models.filter(m => (m.value + ' ' + (m.displayName ?? '')).toLowerCase().includes(needle)).map(model =>
          <SettingsRow key={model.value}><div className="min-w-0 break-all">{model.displayName || model.value}{model.displayName && model.displayName !== model.value && <small className="ml-2 text-muted-foreground">{model.value}</small>}</div>
            <Switch aria-label={model.value} checked={!hidden.has(model.value)} disabled={!settings || save.busy} onCheckedChange={visible => change({ kind: 'models', models: [model.value], visible })} /></SettingsRow>)}</SettingsCard>
      </> : <SettingsCard><SettingsRow><small>{loading ? '正在读取模型…' : !candidateId && !profile?.verified ? '测试连接后可读取模型。' : models ? '程序未提供模型目录。' : '模型目录尚未读取。'}</small></SettingsRow></SettingsCard>}
    </SettingsSection>
  </>
}
