/*
 * [OUTPUT]: 独立浏览器设置使用加宽弹窗，分隔程序路径、前台偏好和操作区。
 * [INPUT]: Independent browser and the existing desktop settings API.
 * [OUTPUT]: External configuration refresh advances untouched field baselines and preserves local drafts; conflicting saves require a new explicit decision.
 * [POS]: 网页检索中的独立浏览器配置弹窗。
 * [PROTOCOL]: Update Header and settings/.folder.md on change.
 */
import { useEffect, useState } from 'react'
import { notify as toast } from '@boai/ui/sonner'
import type { DesktopApi } from '@boai/shared/ipc'
import { browserPluginNames, browserDefaultForeground, mergeBrowserConfigurationDraft, refreshBrowserConfigurationDraft, type BrowserPluginConfig, type BrowserPluginProvider, type BrowserPluginSettings } from '@boai/shared/plugins/browser-tools'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { SettingsHelp } from './settings-layout'
import { showErrorToast } from '@/components/common'

export function WebBrowserSettingsDialog({ api, provider, onClose }: { api: DesktopApi; provider: BrowserPluginProvider; onClose(): void }) {
  const [editor, setEditor] = useState<{ base: BrowserPluginConfig; latest: BrowserPluginSettings; draft: BrowserPluginConfig }>(), [busy, setBusy] = useState(false)
  useEffect(() => {
    let active = true
    setEditor(undefined)
    const refresh = () => { void api.request('getBrowserPluginSettings', { provider }).then(latest => {
      if (!active) return
      setEditor(current => {
        if (current && latest.revision < current.latest.revision) return current
        if (!current || current.draft.headless === current.base.headless && current.draft.executablePath === current.base.executablePath) return { base: latest.config, latest, draft: latest.config }
        const refreshed = refreshBrowserConfigurationDraft(current.base, current.draft, latest.config)
        return { ...current, latest, ...refreshed }
      })
    }).catch(error => { if (active) showErrorToast(error instanceof Error ? error.message : String(error)) }) }
    refresh()
    const unsubscribe = api.subscribe(event => { if (event.type === 'changed') refresh() })
    return () => { active = false; unsubscribe() }
  }, [api, provider])
  const save = async () => {
    if (!editor || busy) return
    setBusy(true)
    try {
      const latest = await api.request('getBrowserPluginSettings', { provider })
      const merged = mergeBrowserConfigurationDraft(editor.base, editor.draft, latest.config)
      if (merged.conflicts.length) {
        setEditor({ base: latest.config, latest, draft: merged.config })
        showErrorToast('配置已被其他入口修改，草稿已保留；请核对后重新保存。')
        return
      }
      await api.request('saveBrowserPluginSettings', { provider, expectedRevision: latest.revision, config: merged.config })
      toast.success('浏览器设置已保存'); onClose()
    } catch (error) { showErrorToast(error instanceof Error ? error.message : String(error)) }
    finally { setBusy(false) }
  }
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose() }}>
    <DialogContent className="gap-6 p-6 sm:max-w-xl">
      <DialogHeader><DialogTitle>{browserPluginNames[provider]}</DialogTitle></DialogHeader>
      <div className="grid gap-5">
        <div className="grid gap-2">
          <label htmlFor="web-browser-executable" className="text-sm font-medium">浏览器程序</label>
          <Input id="web-browser-executable" placeholder="自动选择 Chrome / Chromium" value={editor?.draft.executablePath ?? ''} disabled={!editor || busy} onChange={event => setEditor(value => value && ({ ...value, draft: { ...value.draft, executablePath: event.target.value } }))} />
        </div>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-1">
            <label htmlFor="browser-plugin-foreground" className="text-sm font-medium">默认前台运行</label>
            <SettingsHelp label="默认前台运行说明">关闭后默认以无头模式运行。单次操作可指定其他方式。</SettingsHelp>
          </div>
          <Switch id="browser-plugin-foreground" checked={editor ? browserDefaultForeground(editor.draft) : false} disabled={!editor || busy} onCheckedChange={foreground => setEditor(value => value && ({ ...value, draft: { ...value.draft, headless: !foreground } }))} />
        </div>
      </div>
      <DialogFooter variant="plain"><Button variant="outline" disabled={busy} onClick={onClose}>取消</Button><Button disabled={!editor || busy} onClick={() => { void save() }}>保存</Button></DialogFooter>
    </DialogContent>
  </Dialog>
}
