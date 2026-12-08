/*
 * [OUTPUT]: 2026-11-16暂时注释语音输入页面；旧导航定位回退模型连接，不挂载语音配置。
 * [OUTPUT]: 配置分组复用与本人二级菜单相同的分类元数据。
 * [OUTPUT]: 个人分类与本人菜单共用语义图标映射，插件使用插头图标。
 * [OUTPUT]: 插件页沿原桌面API配置独立浏览器。
 * [OUTPUT]: 语音页复用应用连接快照；插件页传递活跃状态以停止隐藏页面轮询。
 * [OUTPUT]: 十个设置页共用settings-layout；语音输入独立入口沿原导航草稿守卫，数据与备份同样使用共享文档视口留白。
 * [OUTPUT]: 桌面活动与日报独立设置分类；页面只提供采集/活动/确认清理，不提供日报入口。
 * [OUTPUT]: 个人资料常用技能菜单通过Shell导航到资源库技能列表，不打开本页详情。
 * [OUTPUT]: 快捷键分类支持启停/录入与自动保存，传递活跃状态以释放捕获。
 * [OUTPUT]: 2026-10-19 配置分类新增网页检索独立页，沿原活跃读取和页面切换。
 * [OUTPUT]: 设置增加内置插件管理，沿原分类/文档布局与启停真源。
 * [OUTPUT]: 运行选项入口接后台常驻与真实系统登录项状态。
 * [OUTPUT]: 分类成功切换后仅内容区播放 transitions-dev panel reveal；首次/后台不播放，结束释放变换，不重挂当前表单。
 * [OUTPUT]: 模型连接与本机 Agent 独立导航；本机 Agent 子页管理详情顶栏与滚动区。
 * [INPUT]: 设置子页、领域类型、DesktopApi、Shell 共用分栏拖拽线、统一导航图标与公共组件、统一 UI 基础组件。
 * [OUTPUT]: 个人资料分类、受控当前分类及活跃读取标记；设置包含个人资料、模型连接、外观、数据与备份，移除独立外部 Agent 分类；设置分类与内容使用共用可调分栏；与会话共用标题栏和搜索图标尺寸、搜索后独立滚动的设置分类；外观/模型连接共用文档留白，委托子页管理内容与配置弹窗。
 * [POS]: apps/electron/apps/electron/src/renderer/pages/settings/index.tsx。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { ProfileSettings } from './profile'
import { personalSettingsShortcuts, configurationSettingsShortcuts } from './settings-navigation'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Button } from '@/components/ui/button'
import { AppearanceSettings } from './appearance'
import { ShortcutSettings } from './shortcuts'
import { DataSettings } from './data'
import { DesktopSettingsPage } from './desktop'
import { DesktopActivityPage } from './desktop-activity'
import { WebSearchSettingsPage } from './web-search'
import { PluginSettingsPage } from './plugins'
// 暂缓语音输入开发，保留页面源码。
// import { VoiceInputSettingsPage } from './voice-input'
import { useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { LoaderCircle, Search, Contact } from '@/components/icons/index'
import type { Snapshot } from '@boai/shared/domain'
import type { DesktopApi } from '@boai/shared/ipc'
import { Banner, GuardContext, useMutation } from '@/components/common/index'
import { ConnectionSettings } from './connections'
import { LocalAgents, type LocalAgentTarget } from './local-agents'
export type SettingsTab = 'profile' | 'connections' | 'local-agents' | 'data' | 'appearance' | 'shortcuts' | 'desktop' | 'desktop-activity' | 'plugins' | 'web-search' | 'voice-input'
export function SettingsPage({ api, snapshot, refresh, divider, tab: requestedTab, setTab, active, onOpenSkills, localAgentTarget }: { api: DesktopApi; snapshot: Snapshot; refresh: () => Promise<void>; divider: ReactNode; tab: SettingsTab; setTab: (tab: SettingsTab) => void; active: boolean; onOpenSkills: () => void; localAgentTarget?: LocalAgentTarget }) {
  const tab = requestedTab === 'voice-input' ? 'connections' : requestedTab
  const localAgents = tab === 'local-agents'
  const [search, setSearch] = useState('')
  const guard = useContext(GuardContext)
  const { busy, error, run } = useMutation()
  const content = useRef<HTMLDivElement>(null), previousTab = useRef(tab)
  useLayoutEffect(() => {
    const changed = previousTab.current !== tab
    previousTab.current = tab
    const element = content.current
    if (!changed || !active || !element) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    element.style.transition = 'none'
    element.dataset.settled = 'false'
    element.dataset.open = 'false'
    void element.offsetWidth
    element.style.transition = ''
    element.dataset.open = 'true'
    const settle = (event: TransitionEvent) => {
      if (event.target === element) element.dataset.settled = 'true'
    }
    element.addEventListener('transitionend', settle)
    return () => {
      element.removeEventListener('transitionend', settle)
      element.dataset.settled = 'true'
    }
  }, [tab, active])
  const groups = [
    { label: '个人', items: [{ id: 'profile', label: '个人资料', icon: Contact }, ...personalSettingsShortcuts] },
    { label: '配置', items: configurationSettingsShortcuts },
  ] as const
  const matches = groups.flatMap(group => [...group.items]).filter(item => item.label.toLowerCase().includes(search.trim().toLowerCase()))
  return <div className="settings-page"><nav className="page-subnav" aria-label="设置分类">
    <div className="list-heading"><h2>设置</h2></div>
    <InputGroup className="settings-search"><InputGroupAddon><Search /></InputGroupAddon><InputGroupInput aria-label="搜索设置" placeholder="搜索" value={search} onChange={event => setSearch(event.target.value)} /></InputGroup>
    <div className="settings-nav-list">{groups.map(group => {
      const items = group.items.filter(item => matches.some(match => match.id === item.id))
      return items.length > 0 && <div className="settings-nav-group" key={group.label}><p>{group.label}</p>{items.map(item => <Button variant="ghost" size="content" key={item.id} className={tab === item.id ? 'selected' : ''} aria-current={tab === item.id ? 'page' : undefined} onClick={() => guard.navigate(() => { setTab(item.id) })}><item.icon size={16} />{item.label}</Button>)}</div>
    })}
    {!matches.length && <p className="settings-search-empty">没有匹配的设置</p>}</div>
  </nav>{divider}<div className={localAgents ? 'flex min-w-0 flex-1 flex-col' : 'settings-content page-scroll settings-document-content'}>
    <div ref={content} className={'settings-page-transition t-panel-slide' + (localAgents ? ' flex min-h-0 flex-1 flex-col' : '')} data-open="true" data-settled="true">
    {error && <Banner>{error}</Banner>}
    {tab === 'profile' && <ProfileSettings api={api} profile={snapshot.userProfile} active={active} refresh={refresh} onOpenSkills={onOpenSkills} />}
    {tab === 'connections' && <ConnectionSettings connections={snapshot.connections} api={api} refresh={refresh} />}
    {localAgents && <LocalAgents api={api} employees={snapshot.agents} refresh={refresh} active={active} target={localAgentTarget} />}
    {tab === 'appearance' && <AppearanceSettings active={active} />}
    {tab === 'shortcuts' && <ShortcutSettings active={active} />}
    {tab === 'desktop' && <DesktopSettingsPage api={api} active={active} />}
    {tab === 'desktop-activity' && <DesktopActivityPage api={api} active={active} />}
    {tab === 'web-search' && <WebSearchSettingsPage api={api} active={active} />}
    {/* 暂缓开发：{tab === 'voice-input' && <VoiceInputSettingsPage active={active} connections={snapshot.connections} onOpenShortcuts={() => guard.navigate(() => setTab('shortcuts'))} />} */}
    {tab === 'plugins' && <PluginSettingsPage api={api} active={active} />}
    {tab === 'data' && <DataSettings api={api} snapshot={snapshot} busy={busy} run={run} />}
    {busy && <p className="inline-loading"><LoaderCircle className="spinner" size={16} />正在处理…</p>}
  </div></div></div>
}
