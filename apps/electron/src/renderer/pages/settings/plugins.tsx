/*
 * [OUTPUT]: 直接分组展示所有插件，高级扩展按需展开。
 * [INPUT]: 应用插件清单、本人配置和本机扩展。
 * [OUTPUT]: 分组管理工具、文件预览、主题，按需打开本机 Agent 扩展。
 * [POS]: 设置 / 插件。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { useState } from 'react'
import type { DesktopApi } from '@boai/shared/ipc'
import { applicationPlugins, FILE_EXPLORER_PLUGIN_ID } from '@boai/shared/plugins/catalog'
import { DESKTOP_PLUGIN_ID } from '@boai/shared/plugins/desktop-tools'
import { WORKSPACE_UI_ENABLED } from '@/stores/plugins'
import { ChevronRight, Settings } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { DesktopPluginDialog } from './desktop-plugin'
import { SettingsLayout, SettingsCard, SettingsSection, SettingsRow } from './settings-layout'
import { RuntimePluginManager } from './runtime-plugins'
import { PluginFeedback, PluginRow } from './plugin-row'

const groups = [
  { title: '工具', types: ['desktop-tools', 'canvas', 'file-explorer'] },
  { title: '文件预览', types: ['preview'] },
  { title: '主题', types: ['theme'] },
]
const catalog = applicationPlugins.filter(plugin => WORKSPACE_UI_ENABLED || plugin.id !== FILE_EXPLORER_PLUGIN_ID)

const sections = groups.map(group => ({
  title: group.title,
  items: catalog.filter(plugin => plugin.contributions.some(item => group.types.includes(item.type))),
})).filter(group => group.items.length)

export function PluginSettingsPage({ api, active = true }: { api: DesktopApi; active?: boolean }) {
  const [desktopOpen, setDesktopOpen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  return <SettingsLayout title="插件" aria-label="内置插件">
    <PluginFeedback />
    {sections.map((group, index) => <SettingsSection title={group.title} key={group.title} first={index === 0}>
      <SettingsCard>
        {group.items.map(plugin => <PluginRow plugin={plugin} active={active} key={plugin.id}>
          {plugin.id === DESKTOP_PLUGIN_ID && <Button variant="ghost" size="icon-sm" aria-label="配置 Agent Desktop" onClick={() => setDesktopOpen(true)}><Settings /></Button>}
        </PluginRow>)}
      </SettingsCard>
    </SettingsSection>)}
    <SettingsSection title="高级">
      <SettingsCard>
        <SettingsRow><Button variant="ghost" size="content" className="flex w-full items-center justify-between gap-2 py-1.5"
          aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>本机 Agent 扩展<ChevronRight className={expanded ? 'rotate-90' : ''} /></Button></SettingsRow>
        {expanded && <RuntimePluginManager active={active} />}
      </SettingsCard>
    </SettingsSection>
    {desktopOpen && active && <DesktopPluginDialog api={api} onClose={() => setDesktopOpen(false)} />}
  </SettingsLayout>
}
