/*
 * [INPUT]: 页面传入的标签、版本、已选身份、文案和保存回调。
 * [OUTPUT]: 一次整理列表标签、筛选计数与展示顺序。编辑冻结目标与版本，逐次接续成功提交，拒绝外部冲突。
 * [POS]: 通讯录与定时任务共用的标签编辑控件，页面负责各自操作协议。
 * [PROTOCOL]: 修改时同步 Header 和所属目录 .folder.md。
 */
import { useState, type ReactNode } from 'react'
import { Banner, useMutation } from '@/components/common'
import { Check, ChevronRight, Pencil, Search, Trash2, X } from '@/components/icons'
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { ContextMenu, ContextMenuContent, ContextMenuGroup, ContextMenuItem, ContextMenuTrigger } from '@/components/ui/context-menu'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

export type TagTarget = { kind: 'rename' | 'delete'; id: string; name: string; revision: number }
type EditorProps = { busy: boolean; error: string; onClose(): void }
type Tag = { id: string; name: string }

export function indexTags(items: { id: string }[], tags: Tag[], read: (id: string) => string[]) {
  const options = tags.map((tag, order) => ({ ...tag, order, count: 0 }))
  const byId = new Map(options.map(tag => [tag.id, tag]))
  const rows = new Map<string, { ids: string[]; tags: Tag[] }>()
  let untagged = 0
  for (const item of items) {
    const ids = read(item.id)
    if (!ids.length) untagged++
    const assigned = []
    for (const id of new Set(ids)) {
      const tag = byId.get(id)
      if (tag) { tag.count++; assigned.push(tag) }
    }
    // Follow the catalog order for both display and text search, even after reassignment.
    rows.set(item.id, { ids, tags: assigned.sort((a, b) => a.order - b.order) })
  }
  return { options, untagged, row: (id: string) => rows.get(id)! }
}

export function TagFilters({ options, active, untagged, select, edit, busy, browsingDisabled = busy, defaultOpen = false, children }: {
  options: (Tag & { count: number })[]; active?: string; untagged: ReactNode; children: ReactNode
  select(id: string): void; edit(kind: TagTarget['kind'], id: string, name: string): void
  busy: boolean; browsingDisabled?: boolean; defaultOpen?: boolean
}) {
  return <Collapsible defaultOpen={defaultOpen}>
    <CollapsibleTrigger render={<Button variant="ghost" size="content" className="conversation-section-heading contact-manager-filter-heading" />}><i aria-hidden className="app-icon i-carbon-tag" /><span>标签</span><ChevronRight /></CollapsibleTrigger>
    <CollapsibleContent><div className="contact-manager-submenu">
      {untagged}
      {options.map(({ id, name, count }) => <ContextMenu key={id}>
        <ContextMenuTrigger render={<Button variant="ghost" size="content" className="contact-manager-menu" aria-pressed={active === id} aria-label={`筛选标签 ${name}`} disabled={browsingDisabled} onClick={() => select(id)} />}>
          <span className="truncate">{name}</span><span className="contacts-count">{count}</span>
        </ContextMenuTrigger>
        <ContextMenuContent><ContextMenuGroup>
          <ContextMenuItem disabled={busy} onClick={() => edit('rename', id, name)}><Pencil />重命名标签</ContextMenuItem>
          <ContextMenuItem variant="destructive" disabled={busy} onClick={() => edit('delete', id, name)}><Trash2 />删除标签</ContextMenuItem>
        </ContextMenuGroup></ContextMenuContent>
      </ContextMenu>)}
      {children}
    </div></CollapsibleContent>
  </Collapsible>
}

export function TagCreateRow({ revision, busy, error, create, onClose }: EditorProps & {
  revision: number; create(name: string, revision: number): Promise<boolean>
}) {
  const [name, setName] = useState(''), [frozenRevision] = useState(revision)
  const mutation = useMutation(), locked = busy || mutation.busy
  return <>
    <form className="contact-tag-create-row" aria-label="新建标签" onSubmit={event => {
      event.preventDefault()
      if (locked || !name.trim()) return
      void mutation.run(async () => { if (await create(name, frozenRevision)) onClose() })
    }}>
      <Input autoFocus aria-label="标签名称" placeholder="标签名称" maxLength={40} disabled={locked} value={name} onChange={event => setName(event.target.value)} onKeyDown={event => {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); if (!locked) onClose() }
      }} />
      <Button type="submit" variant="ghost" size="icon-sm" aria-label="保存新标签" data-unavailable={!name.trim() || undefined} disabled={locked || !name.trim()}><Check /></Button>
      <Button type="button" variant="ghost" size="icon-sm" aria-label="取消新建标签" disabled={locked} onClick={onClose}><X /></Button>
    </form>
    {(mutation.error || error) && <Banner>{mutation.error || error}</Banner>}
  </>
}

export function TagDialog({ target, busy, error, remove, rename, onClose, retained, description, hideDescription }: EditorProps & {
  target: TagTarget | null; retained: string; description: string; hideDescription?: boolean
  remove(target: TagTarget): Promise<boolean>; rename(target: TagTarget, name: string): Promise<boolean>
}) {
  const [draft, setDraft] = useState({ target, name: target?.name ?? '' })
  if (draft.target !== target) setDraft({ target, name: target?.name ?? '' })
  const close = () => { if (!busy) onClose() }
  if (target?.kind === 'delete') return <AlertDialog open onOpenChange={open => { if (!open) close() }}>
    <AlertDialogContent>
      <AlertDialogHeader><AlertDialogTitle>删除标签？</AlertDialogTitle><AlertDialogDescription>删除“{target.name}”，{retained}保留，其他标签不受影响。</AlertDialogDescription></AlertDialogHeader>
      {error && <Banner>{error}</Banner>}
      <AlertDialogFooter><Button variant="secondary" disabled={busy} onClick={close}>取消</Button><Button variant="destructive" disabled={busy} onClick={() => { void remove(target).then(saved => { if (saved) onClose() }) }}>删除标签</Button></AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
  return <Dialog open={Boolean(target)} onOpenChange={open => { if (!open) close() }}>
    <DialogContent showCloseButton={!busy}>
      <DialogHeader><DialogTitle>重命名标签</DialogTitle><DialogDescription className={hideDescription ? 'sr-only' : undefined}>{description}</DialogDescription></DialogHeader>
      <form onSubmit={event => {
        event.preventDefault()
        if (!target || busy || !draft.name.trim()) return
        void rename(target, draft.name).then(saved => { if (saved) onClose() })
      }}>
        <Input autoFocus aria-label="标签名称" placeholder="标签名称" maxLength={40} disabled={busy} value={draft.name} onChange={event => setDraft({ target, name: event.target.value })} />
        {error && <Banner>{error}</Banner>}
        <DialogFooter variant="plain"><Button type="button" variant="ghost" disabled={busy} onClick={close}>取消</Button><Button type="submit" disabled={busy || !draft.name.trim()}>保存标签</Button></DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}

export function TagAssignment({ tags, ids, revision: current, tagIds, assign, busy, browsingDisabled, active = true, staleMessage, checkboxLabel }: {
  tags: Tag[]; ids: string[]; revision: number; tagIds(id: string): string[]
  assign(ids: string[], tagId: string, mode: 'add' | 'remove', revision: number): Promise<boolean>
  busy: boolean; browsingDisabled?: boolean; active?: boolean; staleMessage: string; checkboxLabel?(name: string): string
}) {
  const [open, setOpen] = useState(false), [query, setQuery] = useState('')
  const [targets, setTargets] = useState(ids)
  const [revision, setRevision] = useState(current)
  const mutation = useMutation(), locked = busy || mutation.busy || !active
  const search = query.trim().toLocaleLowerCase()
  const visible = tags.filter(tag => tag.name.toLocaleLowerCase().includes(search))
  const stale = open && current !== revision
  const counts = new Map<string, number>()
  if (open) for (const id of targets) for (const tag of new Set(tagIds(id))) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  const toggle = (tagId: string, checked: boolean) => {
    if (locked || !targets.length) return
    void mutation.run(async () => {
      if (current !== revision) throw new Error(staleMessage)
      if (await assign(targets, tagId, checked ? 'add' : 'remove', revision)) {
        setRevision(revision + 1)
      }
    })
  }
  return <Popover open={active && open} onOpenChange={next => {
    if (locked) return
    setOpen(next)
    if (next) { mutation.setError(''); setQuery(''); setTargets([...ids]); setRevision(current) }
  }}>
    <PopoverTrigger render={<Button variant="secondary" data-tag-saving={mutation.busy || undefined} disabled={locked} />}><i aria-hidden className="app-icon i-carbon-tag" />设置标签</PopoverTrigger>
    <PopoverContent side="top" align="end" className="contact-tag-assignment" data-tag-saving={mutation.busy || undefined} aria-label="设置标签">
      <InputGroup><InputGroupAddon><Search /></InputGroupAddon><InputGroupInput aria-label="搜索标签" placeholder="搜索标签" value={query} disabled={browsingDisabled || !active} onChange={event => setQuery(event.target.value)} /></InputGroup>
      <div className="contact-tag-options">
        {visible.map(tag => {
          const matching = counts.get(tag.id) ?? 0
          return <label key={tag.id} className="contact-tag-option"><Checkbox aria-label={checkboxLabel?.(tag.name)} checked={Boolean(targets.length) && matching === targets.length} indeterminate={matching > 0 && matching < targets.length} disabled={locked || stale || !targets.length} onCheckedChange={checked => toggle(tag.id, checked)} /><span>{tag.name}</span></label>
        })}
        {!visible.length && <p className="contacts-list-empty">{search ? '没有匹配的标签' : '暂无标签，请先新建标签'}</p>}
      </div>
      {!locked && (stale || mutation.error) && <Banner>{stale ? staleMessage : mutation.error}</Banner>}
    </PopoverContent>
  </Popover>
}
