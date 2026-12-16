/*
 * [INPUT]: 会话文件夹、已筛选的主聊天入口和本地偏好操作。
 * [OUTPUT]: 文件夹标题可折叠和拖动，提供新增、改名、移除及会话右键归组。
 * [POS]: 会话列表分组视图，复用现有拖放、折叠、菜单与确认弹窗。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header，并上浮检查所属目录 .folder.md。
 */
import { useState, type ReactNode } from 'react'
import { DragListGroupTarget, DragListItem } from '@/components/common/drag-list'
import { ChevronRight, FolderOpen, MoreHorizontal, Pencil, Trash2 } from '@/components/icons'
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuRadioGroup, ContextMenuRadioItem, ContextMenuSub, ContextMenuSubContent, ContextMenuSubTrigger, ContextMenuTrigger } from '@/components/ui/context-menu'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { DEFAULT_FOLDER, FOLDER_NAME_LIMIT, type ConversationFolder, type FolderAction } from './use-conversation-folders'

export function MoveToFolder({ folders, current, onMove, disabled }: {
  folders: ConversationFolder[]; current: string; onMove(id: string): void; disabled: boolean
}) {
  return <ContextMenuSub>
    <ContextMenuSubTrigger disabled={disabled}><FolderOpen />移到文件夹</ContextMenuSubTrigger>
    <ContextMenuSubContent>
      <ContextMenuRadioGroup value={current} onValueChange={onMove}>
        {folders.map(folder => <ContextMenuRadioItem value={folder.id} key={folder.id}><span className="truncate">{folder.name}</span></ContextMenuRadioItem>)}
      </ContextMenuRadioGroup>
    </ContextMenuSubContent>
  </ContextMenuSub>
}

export function ConversationFolderSection({ folder, grouped, searching, empty, onOpenChange, onAction, children }: {
  folder: ConversationFolder; grouped: boolean; searching: boolean; empty: boolean; children: ReactNode
  onOpenChange(value: boolean): void; onAction(action: FolderAction): void
}) {
  const custom = folder.id !== DEFAULT_FOLDER
  const actions = (Item: typeof ContextMenuItem | typeof DropdownMenuItem) => <>
    <Item onClick={() => onAction({ kind: 'create' })}><FolderOpen />新增文件夹</Item>
    {custom && <>
      <Item onClick={() => onAction({ kind: 'rename', folder })}><Pencil />重命名</Item>
      <Item variant="destructive" onClick={() => onAction({ kind: 'delete', folder })}><Trash2 />删除文件夹</Item>
    </>}
  </>
  return <DragListGroupTarget id={folder.id} className="conversation-regular-drop">
    <Collapsible className="conversation-regular-list" open={searching || !folder.collapsed} onOpenChange={open => { if (!searching) onOpenChange(open) }}>
      {(!empty || grouped) && <DragListItem id={folder.id}>{({ dragging, dragProps }) =>
        <div className="conversation-folder-heading">
          <ContextMenu>
            <ContextMenuTrigger className="min-w-0 flex-1">
              <CollapsibleTrigger render={<Button variant="ghost" size="content" className={`conversation-section-heading${dragging ? ' drag-list-dragging' : ''}`} {...(grouped ? dragProps : {})} />}>
                <span className="truncate">{folder.name}</span><ChevronRight />
              </CollapsibleTrigger>
            </ContextMenuTrigger>
            <ContextMenuContent>{actions(ContextMenuItem)}</ContextMenuContent>
          </ContextMenu>
          {custom && <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon-xs" className="conversation-folder-menu" aria-label={`${folder.name} 的文件夹操作`} />}><MoreHorizontal /></DropdownMenuTrigger>
            <DropdownMenuContent align="end">{actions(DropdownMenuItem)}</DropdownMenuContent>
          </DropdownMenu>}
        </div>
      }</DragListItem>}
      <CollapsibleContent>
        <div role="group" aria-label={custom ? folder.name : '普通会话'}>
          {children}
          {grouped && empty && <div className="px-2 py-3 text-center text-xs text-muted-foreground">拖动会话到这里</div>}
        </div>
      </CollapsibleContent>
    </Collapsible>
  </DragListGroupTarget>
}

export function ConversationFolderDialog({ action, onSubmit, onClose }: {
  action: FolderAction; onSubmit(name: string): boolean; onClose(): void
}) {
  const [name, setName] = useState(action.kind === 'rename' ? action.folder.name : '')
  const [open, setOpen] = useState(true)
  const dialog = { open, onOpenChange: setOpen, onOpenChangeComplete: (next: boolean) => { if (!next) onClose() } }
  const close = () => setOpen(false)
  const submit = () => { if (onSubmit(name)) close() }
  if (action.kind === 'delete') return <AlertDialog {...dialog}>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>删除“{action.folder.name}”？</AlertDialogTitle>
        <AlertDialogDescription>文件夹内的会话将移回“会话”，聊天记录会保留。</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <Button variant="secondary" onClick={close}>取消</Button>
        <Button variant="destructive" onClick={submit}>删除文件夹</Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
  return <Dialog {...dialog}>
    <DialogContent showCloseButton={false}>
      <form className="grid gap-4" onSubmit={event => { event.preventDefault(); submit() }}>
        <DialogHeader><DialogTitle>{action.kind === 'create' ? '新增文件夹' : '重命名文件夹'}</DialogTitle></DialogHeader>
        <Input autoFocus aria-label="文件夹名称" placeholder="文件夹名称" value={name} maxLength={FOLDER_NAME_LIMIT} onFocus={event => event.currentTarget.select()} onChange={event => setName(event.target.value)} />
        <DialogFooter variant="plain">
          <Button type="button" variant="secondary" onClick={close}>取消</Button>
          <Button type="submit" disabled={!name.trim()}>{action.kind === 'create' ? '创建' : '保存'}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}
