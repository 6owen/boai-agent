/*
 * [OUTPUT]: 高级项展开且页面可见时才刷新本地 ACP 扩展。
 * [INPUT]: Runtime plugin catalog and explicit local package/CAS operations.
 * [OUTPUT]: Page-independent confirmed catalog cache, visible-only usage polling and CAS writes with read-only reconciliation.
 * [POS]: Runtime contributions within the common settings plugin page.
 * [PROTOCOL]: Update Header and settings/.folder.md when changing management.
 */
import { useEffect, useRef, useState } from 'react'
import type { RuntimePluginCatalog } from '@boai/shared/plugins/runtime-catalog'
import { getDesktopClient } from '@/services/request/desktop-client'
import { ErrorToast } from '@/components/common'
import { Button } from '@/components/ui/button'
import { SettingsHelp, SettingsRow } from './settings-layout'
import { Switch } from '@/components/ui/switch'
import { getSettingsQuery, useSettingsQuery } from '@/stores/settings-query'
export function RuntimePluginManager({ query, active: visible = true }: { query: string; active?: boolean }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const api = getDesktopClient()
  const cache = api && getSettingsQuery<RuntimePluginCatalog>(api, 'runtime-plugins', {
    read: () => api.request('listRuntimePlugins', undefined), staleTime: 3000, refreshOnFocus: true,
    merge: (previous, next) => previous && next.revision < previous.revision ? previous : next,
    onEvent: (event, current) => { if (event.type === 'changed' && !event.conversationId) current.invalidate() },
  })
  const { data: catalog } = useSettingsQuery(cache, visible)
  const current = useRef({ api, visible })
  current.current = { api, visible }
  useEffect(() => {
    current.current = { api, visible }
    return () => { current.current = { api, visible: false } }
  }, [api, visible])
  useEffect(() => {
    if (!cache || !visible || busy) return
    const timer = setInterval(() => void cache.ensure({ silent: true }), 3000)
    return () => clearInterval(timer)
  }, [cache, visible, busy])
  async function run(operation: () => Promise<RuntimePluginCatalog | null>) {
    if (busy || !cache || !visible) return; setBusy(true); setError('')
    try { const value = await operation(); if (value) cache.accept(value) }
    catch (error) {
      setError(error instanceof Error ? error.message : String(error))
      // Reconcile unknown writes once when visible; never restart hidden polling or replay a write.
      if (current.current.api === api && current.current.visible) await cache.refresh()
      else cache.invalidate()
    }
    finally { setBusy(false) }
  }
  const plugins = catalog?.plugins.filter(plugin => `${plugin.manifest.name} ${plugin.manifest.id} ${plugin.manifest.description}`.toLowerCase().includes(query.trim().toLowerCase())) ?? []
  return <>
    <ErrorToast>{error || catalog?.diagnostic}</ErrorToast>
    {plugins.map(item => <SettingsRow key={item.manifest.id} data-application-plugin={item.manifest.id}>
      <div className="flex min-w-0 items-center gap-1">
        <label className="truncate font-medium" htmlFor={`runtime-${item.manifest.id}`}>{item.manifest.name}</label>
        <SettingsHelp label={item.manifest.name + '说明'}>{item.manifest.description}</SettingsHelp>
        {!item.bundled && <small className="text-muted-foreground">{item.manifest.version}</small>}
      </div>
      <div className="appearance-row-controls">
        {!!item.inUse && <small className="text-muted-foreground">{item.inUse} 个执行{item.enabled ? '进行中' : '正在收尾'}</small>}
        {!item.bundled && <Button size="sm" variant="ghost" disabled={!visible || busy || !!item.inUse || catalog?.readOnly} onClick={() => void run(() => api!.request('uninstallRuntimePlugin', { id: item.manifest.id, expectedRevision: catalog!.revision }))}>卸载</Button>}
        <Switch id={`runtime-${item.manifest.id}`} aria-label={`${item.manifest.name}运行时`} checked={item.enabled} disabled={!visible || busy || catalog?.readOnly} onCheckedChange={enabled => void run(() => api!.request('setRuntimePluginEnabled', { id: item.manifest.id, enabled, expectedRevision: catalog!.revision }))} />
      </div>
    </SettingsRow>)}
    {catalog && !plugins.length && <p className="field-hint py-3">没有匹配的运行时插件。</p>}
    <SettingsRow>
      <div className="flex items-center gap-1">本地扩展<SettingsHelp label="本地扩展说明">仅从可信目录安装包含清单和许可证的 ACP 扩展。</SettingsHelp></div>
      <Button size="sm" variant="secondary" disabled={!visible || busy || !catalog || catalog.readOnly} onClick={() => void run(() => api!.request('installRuntimePlugin', { expectedRevision: catalog!.revision }))}>安装或更新插件</Button>
    </SettingsRow>
  </>
}
