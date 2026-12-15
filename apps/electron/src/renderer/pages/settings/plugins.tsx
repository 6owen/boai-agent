/*
 * [INPUT]: 应用插件清单、本人配置以及网页检索设置导航。
 * [OUTPUT]: 分组管理应用能力，按需打开本机 Agent 扩展，不重复维护检索和浏览器开关。
 * [POS]: 设置 / 插件。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { useState } from 'react'
import type { DesktopApi } from '@boai/shared/ipc'
import { applicationPlugins, FILE_EXPLORER_PLUGIN_ID } from '@boai/shared/plugins/catalog'
import { DESKTOP_PLUGIN_ID } from '@boai/shared/plugins/desktop-tools'
import { WORKSPACE_UI_ENABLED } from '@/stores/plugins'
import { ChevronRight, Search, Settings } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { DesktopPluginDialog } from './desktop-plugin'
import { SettingsLayout, SettingsCard, SettingsSection, SettingsRow } from './settings-layout'
import { RuntimePluginManager } from './runtime-plugins'
import { PluginFeedback, PluginRow } from './plugin-row'

const groups = [
  { title: '工具', types: ['desktop-tools', 'canvas', 'file-explorer'] },
  { title: '文件预览', types: ['preview'] },
  { title: '主题', types: ['theme'] },
]
const web = ['application-browser', 'browser-tools', 'web-search']
const catalog = applicationPlugins.filter(plugin => WORKSPACE_UI_ENABLED || plugin.id !== FILE_EXPLORER_PLUGIN_ID)

export function PluginSettingsPage({ api, active = true, onOpenWebSearch }: { api: DesktopApi; active?: boolean; onOpenWebSearch?(): void }) {
  const [desktopOpen, setDesktopOpen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [query, setQuery] = useState('')
  const term = query.trim().toLowerCase()
  const matches = (value: string) => value.toLowerCase().includes(term)
  const plugins = catalog.filter(plugin => matches([plugin.name, plugin.description, plugin.id].join(' ')))
  const searchLink = !!onOpenWebSearch && (matches('网页检索 浏览器') || plugins.some(plugin => plugin.contributions.some(item => web.includes(item.type))))
  const sections = groups.map(group => ({ ...group, items: (matches(group.title) ? catalog : plugins)
    .filter(plugin => plugin.contributions.some(item => group.types.includes(item.type))) }))
    .filter(group => group.items.length || group.title === '工具' && searchLink)
  return <SettingsLayout title="插件" aria-label="内置插件" actions={
    <InputGroup className="w-44 max-w-[55%]"><InputGroupAddon><Search /></InputGroupAddon><InputGroupInput aria-label="搜索插件" placeholder="搜索插件" value={query} onChange={event => setQuery(event.target.value)} /></InputGroup>
  }>
    <PluginFeedback />
    {sections.map((group, index) => <SettingsSection title={group.title} key={group.title} first={index === 0}>
      <SettingsCard>
        {group.title === '工具' && searchLink && <SettingsRow>
          <Button variant="ghost" size="content" className="flex w-full items-center justify-between gap-2 py-1.5" onClick={onOpenWebSearch}>
            网页检索与浏览器<ChevronRight className="text-muted-foreground" />
          </Button>
        </SettingsRow>}
        {group.items.map(plugin => <PluginRow plugin={plugin} active={active} key={plugin.id}>
          {plugin.id === DESKTOP_PLUGIN_ID && <Button variant="ghost" size="icon-sm" aria-label="配置 Agent Desktop" onClick={() => setDesktopOpen(true)}><Settings /></Button>}
        </PluginRow>)}
      </SettingsCard>
    </SettingsSection>)}
    {!sections.length && !expanded && <p className="field-hint py-3">没有匹配的插件。</p>}
    <SettingsSection title="高级">
      <SettingsCard>
        <SettingsRow><Button variant="ghost" size="content" className="flex w-full items-center justify-between gap-2 py-1.5"
          aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>本机 Agent 扩展<ChevronRight className={expanded ? 'rotate-90' : ''} /></Button></SettingsRow>
        {expanded && <RuntimePluginManager query={query} active={active} />}
      </SettingsCard>
    </SettingsSection>
    {desktopOpen && active && <DesktopPluginDialog api={api} onClose={() => setDesktopOpen(false)} />}
  </SettingsLayout>
}
