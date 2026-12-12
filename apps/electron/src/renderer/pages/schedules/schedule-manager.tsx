/*
 * [OUTPUT]: 筛选、搜索与批量编辑共用标签索引和编辑器，保存沿原版本化操作。
 * [INPUT]: 计划列表、独立标签偏好及关闭回调。
 * [OUTPUT]: 通讯录同款双栏管理：标签筛选/搜索、表格多选及批量设置标签；提交锁和版本保持。
 * [POS]: schedules 管理弹窗，仅编辑展示标签。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header 与所属目录 .folder.md。
 */
import { useState } from 'react'
import type { AutomationsView } from '@boai/shared/domain'
import { scheduleTagIds, sortedSchedules } from '@boai/shared/domain/schedule-list'
import { Banner } from '@/components/common'
import { Clock, Plus, Search, X } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { indexTags, TagAssignment, TagCreateRow, TagDialog, TagFilters, type TagTarget } from '@/components/common/tag-editor'
import { scheduleSummary } from './schedule-presentation'
import type { useScheduleList } from './use-schedule-list'

type Filter = { kind: 'all' } | { kind: 'untagged' } | { kind: 'tag'; id: string }
export function ScheduleManager({ definitions, preferences, onClose }: {
  definitions: AutomationsView['definitions']; preferences: ReturnType<typeof useScheduleList>; onClose(): void
}) {
  const [filter, setFilter] = useState<Filter>({ kind: 'all' }), [query, setQuery] = useState(''), [selectedIds, setSelectedIds] = useState<string[]>([])
  const [tagTarget, setTagTarget] = useState<TagTarget | null>(null), [creatingTag, setCreatingTag] = useState<number | null>(null)
  const value = preferences.value, disabled = preferences.busy || !value
  const tags = value?.tags ?? [], search = query.trim().toLocaleLowerCase()
  const activeFilter = filter.kind === 'tag' && !tags.some(tag => tag.id === filter.id) ? { kind: 'all' } as const : filter
  const tasks = sortedSchedules(definitions, value?.order ?? [])
  const index = indexTags(tasks, tags, id => scheduleTagIds(value, id))
  const visible = tasks.filter(task => {
    const { ids, tags: assigned } = index.row(task.id)
    return (activeFilter.kind === 'all' || activeFilter.kind === 'untagged' && !ids.length || activeFilter.kind === 'tag' && ids.includes(activeFilter.id)) && (!search || `${task.name} ${assigned.map(tag => tag.name).join(' ')}`.toLocaleLowerCase().includes(search))
  })
  const visibleIds = new Set(visible.map(task => task.id))
  const selected = selectedIds.filter(id => visibleIds.has(id)), chosen = new Set(selected)
  if (selected.length !== selectedIds.length) setSelectedIds(selected)
  if (activeFilter !== filter) { setFilter(activeFilter); setSelectedIds([]) }
  const chooseFilter = (next: Filter) => { setFilter(next); setSelectedIds([]) }
  const toggle = (id: string) => setSelectedIds(previous => previous.includes(id) ? previous.filter(item => item !== id) : [...previous, id])
  const startTag = (kind: TagTarget['kind'], id: string, name: string) => { if (value) setTagTarget({ kind, id, name, revision: value.revision }) }
  const close = () => { if (!disabled && !tagTarget) onClose() }
  const nav = (label: string, count: number, next: Filter, selected: boolean) => <Button variant="ghost" size="content" className="contact-manager-menu" aria-pressed={selected} disabled={disabled} onClick={() => chooseFilter(next)}><span className="truncate">{label}</span><span className="contacts-count">{count}</span></Button>
  return <Dialog open onOpenChange={open => { if (!open) close() }}>
    <DialogContent className="contact-manager schedule-manager" aria-label="定时任务管理" style={{ display: 'flex', gap: 0, width: 'var(--contact-manager-width)', maxWidth: 'none', height: 'var(--contact-manager-height)', padding: 0, overflow: 'hidden' }} showCloseButton={false}>
      <DialogDescription className="sr-only">筛选、搜索和批量设置定时任务标签。</DialogDescription>
      <aside className="contact-manager-sidebar" aria-label="定时任务管理筛选">
        <div className="contact-manager-sidebar-heading"><Clock /><span>定时任务</span></div>
        {nav('全部', tasks.length, { kind: 'all' }, activeFilter.kind === 'all')}
        <p className="contact-manager-filter-label">筛选</p>
        <TagFilters options={index.options} active={activeFilter.kind === 'tag' ? activeFilter.id : undefined} busy={disabled} defaultOpen
          untagged={nav('无标签', index.untagged, { kind: 'untagged' }, activeFilter.kind === 'untagged')}
          select={id => chooseFilter({ kind: 'tag', id })} edit={startTag}>
          {creatingTag !== null ? <TagCreateRow key={creatingTag} revision={creatingTag} busy={disabled} error={preferences.error}
            create={(name, revision) => preferences.change({ kind: 'create-tag', name }, revision)} onClose={() => setCreatingTag(null)} /> : <Button variant="secondary" size="sm" className="contact-manager-create-tag" disabled={disabled} onClick={() => { if (value) setCreatingTag(value.revision) }}><Plus /><span>新建标签</span></Button>}
        </TagFilters>
      </aside>
      <section className="contact-manager-main">
        <header className="contact-manager-header"><DialogTitle>{activeFilter.kind === 'all' ? '定时任务管理' : activeFilter.kind === 'untagged' ? '无标签' : tags.find(tag => tag.id === activeFilter.id)?.name}</DialogTitle><InputGroup style={{ width: 'var(--contact-manager-search-width)', flex: 'var(--contact-manager-search-flex)' }}><InputGroupAddon><Search /></InputGroupAddon><InputGroupInput aria-label="搜索管理定时任务" placeholder="搜索名称或标签" value={query} onChange={event => { setQuery(event.target.value); setSelectedIds([]) }} /></InputGroup><Button variant="ghost" size="icon-sm" aria-label="关闭定时任务管理" disabled={disabled} onClick={close}><X /></Button></header>
        {preferences.error && <Banner>{preferences.error}</Banner>}
        <div className="contact-manager-table-scroll">
          <Table className="contact-manager-table"><TableHeader><TableRow><TableHead className="contact-manager-check"><Checkbox aria-label="全选当前结果" checked={visible.length > 0 && chosen.size === visible.length} indeterminate={chosen.size > 0 && chosen.size < visible.length} disabled={disabled || !visible.length} onCheckedChange={checked => setSelectedIds(checked ? visible.map(task => task.id) : [])} /></TableHead><TableHead>定时任务</TableHead><TableHead>执行时间</TableHead><TableHead>标签</TableHead><TableHead>状态</TableHead></TableRow></TableHeader>
            <TableBody>{visible.map(task => <TableRow key={task.id} data-state={chosen.has(task.id) ? 'selected' : undefined} tabIndex={disabled ? -1 : 0} aria-selected={chosen.has(task.id)} onClick={() => { if (!disabled) toggle(task.id) }} onKeyDown={event => { if (event.target === event.currentTarget && (event.key === ' ' || event.key === 'Enter')) { event.preventDefault(); if (!disabled) toggle(task.id) } }}>
              <TableCell className="contact-manager-check"><Checkbox aria-label={`选择 ${task.name}`} checked={chosen.has(task.id)} disabled={disabled} onClick={event => event.stopPropagation()} onCheckedChange={() => toggle(task.id)} /></TableCell>
              <TableCell><div className="contact-manager-identity"><Clock /><span title={task.name}>{task.name}</span></div></TableCell><TableCell>{scheduleSummary(task)}</TableCell>
              <TableCell><div className="contact-manager-tags">{index.row(task.id).tags.map(tag => <span key={tag.id}>{tag.name}</span>)}</div></TableCell><TableCell>{task.enabled ? '已启用' : '已暂停'}</TableCell>
            </TableRow>)}</TableBody>
          </Table>
          {!visible.length && <div className="contact-manager-empty"><p>{search ? '没有匹配的定时任务' : '暂无定时任务'}</p></div>}
        </div>
        {selected.length > 0 && value && <footer className="contact-manager-selection" aria-label="批量操作"><div><span>已选择 <span className="text-primary">{selected.length}</span> 项</span><Button variant="ghost" size="sm" className="text-primary" disabled={disabled} onClick={() => setSelectedIds([])}>取消选择</Button></div><TagAssignment key={selected.join(':')} ids={selected} busy={disabled}
                revision={value.revision} tags={value.tags} tagIds={id => scheduleTagIds(value, id)} staleMessage="定时任务标签已变化，请关闭标签面板后重新选择。"
                assign={(automationIds, id, mode, revision) => preferences.change({ kind: 'set-tags', automationIds, tagIds: [id], mode }, revision)} /></footer>}
      </section>
    </DialogContent>
    <TagDialog target={tagTarget} busy={disabled} error={preferences.error}
      retained="定时任务及执行记录" description="修改标签名称，任务和其他标签保持。" hideDescription
      remove={target => preferences.change({ kind: 'delete-tag', tagId: target.id }, target.revision)}
      rename={(target, name) => preferences.change({ kind: 'rename-tag', tagId: target.id, name }, target.revision)}
      onClose={() => setTagTarget(null)} />
  </Dialog>
}
