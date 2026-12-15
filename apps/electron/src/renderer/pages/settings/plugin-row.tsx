/*
 * [INPUT]: 内置插件声明、当前版本的启停配置和已挂载视图。
 * [OUTPUT]: 插件和网页检索共用的开关、配置入口与使用提示。
 * [POS]: 设置中的单项应用插件，版本仲裁沿用插件仓库。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { useSyncExternalStore, type ReactNode } from 'react'
import { pluginAvailability, type ApplicationPluginManifest } from '@boai/shared/plugins/types'
import { pluginUsage, setPluginEnabled, usePlugins } from '@/stores/plugins'
import { ErrorToast } from '@/components/common'
import { Switch } from '@/components/ui/switch'
import { SettingsHelp, SettingsRow } from './settings-layout'

export function PluginFeedback() {
  const { error, settings } = usePlugins()
  return <ErrorToast>{error || settings.diagnostic}</ErrorToast>
}

export function PluginRow({ plugin, active, children, name = plugin.name }: {
  plugin: ApplicationPluginManifest; active: boolean; children?: ReactNode; name?: string
}) {
  const { settings, ready, busy } = usePlugins()
  const activity = useSyncExternalStore(pluginUsage.subscribe, pluginUsage.snapshot, pluginUsage.snapshot)[plugin.id]
  const availability = pluginAvailability(plugin, settings)
  const id = 'plugin-' + plugin.id
  return <SettingsRow data-application-plugin={plugin.id}>
    <div className="flex min-w-0 items-center gap-1 font-medium">
      <label htmlFor={id}>{name}</label>
      <SettingsHelp label={name + '说明'}>{plugin.description}</SettingsHelp>
    </div>
    <div className="appearance-row-controls">
      {availability === 'incompatible' ? <small>版本不兼容</small> : !!activity?.views &&
        <small className="text-muted-foreground">{availability === 'disabled' ? '关闭视图后停用' : `正在使用 · ${activity.views} 个视图`}</small>}
      {activity?.failure && <SettingsHelp label="预览异常">最近一次预览加载失败，请重新打开预览。</SettingsHelp>}
      {children}
      <Switch id={id} aria-label={name} checked={ready && availability === 'enabled'}
        disabled={!active || !ready || !!busy || settings.readOnly || availability === 'incompatible'}
        onCheckedChange={enabled => { void setPluginEnabled(plugin.id, enabled) }} />
    </div>
  </SettingsRow>
}
