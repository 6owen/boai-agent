/*
 * [OUTPUT]: 侧栏和个人菜单共用当前可见分类。
 * [OUTPUT]: 设置侧栏及本人菜单共用存储入口。
 * [OUTPUT]: 2026-11-16暂时注释语音输入分类；设置侧栏与本人二级菜单同步隐藏。
 * [OUTPUT]: 配置设置分类与本人二级菜单共用名称和语义图标。
 * [INPUT]: Shared offline icons and personal settings destinations.
 * [OUTPUT]: One label/icon mapping for settings navigation and the user dropdown.
 * [POS]: Personal settings shortcut metadata; navigation remains with each caller.
 * [PROTOCOL]: Update Header and owning .folder.md on change.
 */
import { DESKTOP_ACTIVITY_ENABLED } from '@boai/shared/domain/desktop-activity'
import { Palette, Keyboard, Power, Monitor, Sparkles, Search, Plug, DiskDrive } from '@/components/icons/index'
export const personalSettingsShortcuts = [
  { id: 'appearance', label: '外观', icon: Palette },
  { id: 'shortcuts', label: '快捷键', icon: Keyboard },
  { id: 'desktop', label: '运行选项', icon: Power },
  ...(DESKTOP_ACTIVITY_ENABLED ? [{ id: 'desktop-activity', label: '桌面活动与日报', icon: Monitor }] as const : []),
] as const

export const configurationSettingsShortcuts = [
  { id: 'connections', label: '服务商', icon: Sparkles },
  { id: 'web-search', label: '网页检索', icon: Search },
  // 暂缓开发：恢复时同时重新启用插件注册和设置页面。
  // { id: 'voice-input', label: '语音输入', icon: Mic },
  { id: 'plugins', label: '插件', icon: Plug },
  { id: 'storage', label: '存储', icon: DiskDrive },
] as const
