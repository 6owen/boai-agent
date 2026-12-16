/*
 * [OUTPUT]: 应用更新和命令行工具合用设置卡片，信息居左，操作居右。
 * [OUTPUT]: 运行选项复用按DesktopApi隔离的设置缓存；事件/保存接受真实版本，切回直接显示，聚焦后台核实系统登录项。
 * [OUTPUT]: 页面无副标题或卡片下说明；后台/登录/隐藏启动说明归标签旁SettingsHelp，原保存保持。
 * [OUTPUT]: 桌面活动与日报迁至独立设置分类；本页保留后台运行与 CLI。
 * [OUTPUT]: 运行选项复用全局组件及 Sonner。
 * [INPUT]: 类型化桌面设置 IPC、变化订阅与共用 Card/Switch。
 * [OUTPUT]: 后台常驻、实际登录项状态与隐藏启动设置；共用有界文档容器，即时保存。
 * [POS]: 设置中的运行选项；保持 BOAI 原组件和样式。
 * [PROTOCOL]: 变化同步 Header 与所属 .folder.md。
 */
import { useState } from 'react'
import { SettingsLayout, SettingsCard, SettingsRow, SettingsHelp } from './settings-layout'
import { Switch } from '@/components/ui/switch'
import { Banner } from '@/components/common'
import type { DesktopApi } from '@boai/shared/ipc'
import type { DesktopPatch, DesktopSettings } from '@boai/shared/ipc/desktop'
import { CliInstallationRow } from './cli-installation'
import { AppUpdatesRow } from './app-updates'
import { getSettingsQuery, useSettingsQuery } from '@/stores/settings-query'

const loginHints: Record<DesktopSettings['login']['status'], string> = {
  enabled: '已启用系统登录启动。', disabled: '系统登录启动未启用。',
  'requires-approval': '请在系统设置的登录项中允许 BoAI Agent 运行。',
  development: '安装应用后可设置开机启动，开发模式不会修改系统登录项。',
  unsupported: '当前系统暂不支持设置开机启动。', error: '无法读取系统登录项，请稍后重试。',
}
export function DesktopSettingsPage({ api, active }: { api: DesktopApi; active: boolean }) {
  const query = getSettingsQuery(api, 'desktop-settings', {
    read: () => api.request('getDesktopSettings', undefined), staleTime: 60_000, refreshOnFocus: true,
    merge: (previous, next) => previous && previous.revision > next.revision ? previous : next,
    onEvent: (event, current) => {
      if (event.type === 'desktop:changed' && event.settings.revision >= (current.store.getState().data?.revision ?? -1)) current.accept(event.settings)
    },
  })
  const { data: settings } = useSettingsQuery(query, active)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const update = async (patch: DesktopPatch) => {
    if (!settings || busy || !active) return
    setBusy(true); setError('')
    try { query.accept(await api.request('updateDesktopSettings', { patch, expectedRevision: settings.revision })) }
    catch (error) { setError(error instanceof Error ? error.message : String(error)); await query.refresh() }
    finally { setBusy(false) }
  }
  const disabled = busy || !active || !settings || Boolean(settings.error)
  return <SettingsLayout title="运行选项">
    {error && <Banner>{error}</Banner>}{settings?.error && <Banner>{settings.error}</Banner>}
    <SettingsCard>
      <SettingsRow><div className="flex items-center gap-1 font-medium"><label htmlFor="desktop-background">关闭窗口后继续运行</label><SettingsHelp label="后台运行说明">
        <p>关闭窗口后继续接收渠道消息和执行定时任务，可通过托盘或菜单栏重新打开窗口。退出应用会停止运行。</p>
        <p>电脑需保持开机、联网，休眠期间无法接收消息。</p>
        {settings && !settings.trayAvailable && <p>系统托盘不可用，关闭窗口将按系统默认行为处理。</p>}
      </SettingsHelp></div><Switch id="desktop-background" aria-label="关闭窗口后继续运行" checked={settings?.preferences.runInBackground ?? false} disabled={disabled || !settings?.trayAvailable} onCheckedChange={value => { void update({ runInBackground: value }) }} /></SettingsRow>
      <SettingsRow><div className="flex items-center gap-1 font-medium"><label htmlFor="desktop-login">开机启动</label><SettingsHelp label="开机启动说明">{settings ? loginHints[settings.login.status] : '正在读取运行设置…'}</SettingsHelp></div><Switch id="desktop-login" aria-label="开机启动" checked={settings?.login.enabled ?? false} disabled={disabled || !settings?.login.supported || settings.login.status === 'error'} onCheckedChange={value => { void update({ openAtLogin: value }) }} /></SettingsRow>
      <SettingsRow><div className="flex items-center gap-1 font-medium"><label htmlFor="desktop-hidden">登录后隐藏启动</label><SettingsHelp label="隐藏启动说明">登录后在后台运行，不自动打开窗口。需先开启“关闭窗口后继续运行”。</SettingsHelp></div><Switch id="desktop-hidden" aria-label="登录后隐藏启动" checked={settings?.preferences.startHidden ?? false} disabled={disabled || !settings?.preferences.runInBackground} onCheckedChange={value => { void update({ startHidden: value }) }} /></SettingsRow>
    </SettingsCard>
    <SettingsCard className="mt-6">
      <AppUpdatesRow api={api} active={active} />
      <CliInstallationRow api={api} active={active} />
    </SettingsCard>
  </SettingsLayout>
}
