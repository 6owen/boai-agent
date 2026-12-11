/* The API catalog keeps search and add actions fixed above its resizable, sortable provider list. */
import { useContext, useRef, useState, type RefObject } from 'react'
import type { Connection } from '@boai/shared/domain'
import type { DesktopApi } from '@boai/shared/ipc'
import { GuardContext } from '@/components/common'
import { useEditorGuard } from '@/components/common/use-editor-guard'
import { presets } from '@/components/connection-provider-icon'
import { FolderOpen, Plus, Search, Sparkles, X } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable'
import { ScrollArea } from '@/components/ui/scroll-area'
import { ProviderList, type ProviderId } from './provider-list'
import { ConnectionEditor } from './connections'
import { LocalModelImport } from './local-model-import'

export function ProviderManager({ api, connections, onSaved, onClose, finalFocus }: {
  api: DesktopApi; connections: Connection[]
  onSaved(): Promise<void>; onClose(): void; finalFocus: RefObject<HTMLButtonElement | null>
}) {
  const [selected, setSelected] = useState<ProviderId>('deepseek')
  const [query, setQuery] = useState('')
  const [dialog, setDialog] = useState<'import' | 'custom' | null>(null)
  const [working, setWorking] = useState(false)
  const customButton = useRef<HTMLButtonElement>(null), importButton = useRef<HTMLButtonElement>(null)
  const guard = useContext(GuardContext)
  const navigate = (next: () => void) => guard.navigate(next, { resetOnDiscard: false })
  const select = (next: ProviderId) => { if (next !== selected) navigate(() => setSelected(next)) }
  const close = () => { if (!dialog && !working) navigate(onClose) }
  return <Dialog open onOpenChange={open => { if (!open) close() }}>
    <DialogContent aria-label="添加连接" className="contact-manager provider-manager" showCloseButton={false} initialFocus={false} finalFocus={finalFocus}
      style={{ display: 'flex', gap: 0, width: 'var(--contact-manager-width)', maxWidth: 'none', height: 'var(--contact-manager-height)', padding: 0, overflow: 'hidden' }}>
      <ResizablePanelGroup orientation="horizontal" className="min-h-0 min-w-0 flex-1">
        <ResizablePanel defaultSize="220px" minSize="165px" maxSize="45%">
          <aside className="contact-manager-sidebar provider-manager-sidebar" aria-label="服务商列表">
            <header className="contact-manager-sidebar-heading">
              <Sparkles /><span>服务商</span>
            </header>
            <div className="flex shrink-0 flex-col gap-2 px-3 pb-3">
              <InputGroup><InputGroupAddon><Search /></InputGroupAddon>
                <InputGroupInput aria-label="搜索服务商" placeholder="搜索服务商" value={query} onChange={event => setQuery(event.target.value)} />
              </InputGroup>
              <div className="grid grid-cols-2 gap-2">
                <Button ref={importButton} variant="secondary" className="min-w-0 px-1.5" disabled={working} onClick={() => setDialog('import')}>
                  <FolderOpen size={14} />导入
                </Button>
                <Button ref={customButton} variant="secondary" className="min-w-0 px-1.5" disabled={working} onClick={() => setDialog('custom')}>
                  <Plus size={14} />自定义
                </Button>
              </div>
            </div>
            <ScrollArea className="min-h-0 flex-1" viewportProps={{ className: 'overscroll-contain scroll-fade-y scroll-fade-6', 'aria-label': '服务商目录' }}>
              <ProviderList query={query} selected={selected} disabled={working} onSelect={select} />
            </ScrollArea>
          </aside>
        </ResizablePanel>
        <ResizableHandle className="resize-handle bg-transparent hover:bg-ring data-[separator=hover]:bg-ring data-[separator=active]:bg-ring" aria-label="调整服务商列表宽度" />
        <ResizablePanel minSize="55%">
          <section className="contact-manager-main h-full">
            <header className="contact-manager-header">
              <DialogTitle>{presets[selected].label}</DialogTitle>
              <Button variant="ghost" size="icon-sm" aria-label="关闭模型连接配置" disabled={working} onClick={close}><X /></Button>
            </header>
            <div key={selected} className="provider-manager-fields">
              <ConnectionEditor inline api={api} presetId={selected} onWorking={setWorking} onSaved={onSaved} onCancel={onClose} />
            </div>
          </section>
        </ResizablePanel>
      </ResizablePanelGroup>
      {dialog === 'import' && <LocalModelImport api={api} connections={connections} onSaved={onSaved} onClose={() => setDialog(null)} finalFocus={importButton} />}
      {dialog === 'custom' && <CustomProviderDialog api={api} onSaved={onSaved} onClose={() => setDialog(null)} finalFocus={customButton} />}
    </DialogContent>
  </Dialog>
}

function CustomProviderDialog({ api, onSaved, onClose, finalFocus }: {
  api: DesktopApi; onSaved(): Promise<void>; onClose(): void; finalFocus: RefObject<HTMLButtonElement | null>
}) {
  const { guard, confirmation } = useEditorGuard({ reset() {} })
  return <GuardContext.Provider value={guard}>
    <ConnectionEditor api={api} onSaved={onSaved} onCancel={onClose} finalFocus={finalFocus} />
    {confirmation}
  </GuardContext.Provider>
}
