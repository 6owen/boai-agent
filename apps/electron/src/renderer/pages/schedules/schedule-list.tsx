/*
 * [INPUT]: 定时任务、选中项、提交状态和导航、创建、删除回调。
 * [OUTPUT]: 每项任务按创建时间显示一次，右键删除，标题栏的更多菜单仅含执行记录。
 * [POS]: 定时任务左栏，列表与执行记录独立读取。
 * [PROTOCOL]: 一旦本文件变化，必须同步更新 Header 与所属目录 .folder.md。
 */
import type { ReactNode } from 'react'
import type { AutomationDefinition } from '@boai/shared/domain'
import { Loading } from '@/components/common'
import { CircleHelp, Clock, MoreHorizontal, Trash2 } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from '@/components/ui/context-menu'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { scheduleSummary } from './schedule-presentation'

export function ScheduleList({ definitions, loading, busy, selectedId, onSelect, onHistory, onDelete, create }: {
  definitions: AutomationDefinition[]; loading: boolean; busy: boolean; selectedId?: string
  onSelect(id: string): void; onHistory(): void; onDelete(target: { id: string; name: string }): void; create: ReactNode
}) {
  const tasks = [...definitions].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id))
  return <>
    <div className="list-heading">
      <div className="schedule-list-title"><h2>定时任务</h2>
        <Tooltip>
          <TooltipTrigger delay={500} render={<Button variant="ghost" size="icon-xs" aria-label="定时任务说明" />}><CircleHelp /></TooltipTrigger>
          <TooltipContent className="max-w-xs">应用打开或最小化时，按时向员工发送指令。退出或休眠后，恢复时只补发最近 10 分钟内的一次。暂停不影响已发送的指令。</TooltipContent>
        </Tooltip>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="定时任务选项" />}><MoreHorizontal /></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto min-w-48 whitespace-nowrap">
          <DropdownMenuItem onClick={onHistory}><Clock />执行记录</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
    {create}
    <div className="contacts-sections">
      <div className="conversation-section-heading contacts-section-heading"><span>全部定时任务</span><span className="contacts-count">{tasks.length}</span></div>
      <div role="group" aria-label="全部定时任务" className="schedule-items">
        {tasks.map(task => <ContextMenu key={task.id}>
          <ContextMenuTrigger render={<Button variant="ghost" size="content" className={`schedule-item${selectedId === task.id ? ' selected' : ''}`} />}
            aria-label={task.name} aria-current={selectedId === task.id ? 'page' : undefined} onClick={() => onSelect(task.id)}>
            <strong title={task.name}>{task.name}</strong><small>{scheduleSummary(task)}</small>
          </ContextMenuTrigger>
          <ContextMenuContent>
            <ContextMenuItem variant="destructive" disabled={busy || loading} onClick={() => onDelete({ id: task.id, name: task.name })}><Trash2 />删除</ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>)}
      </div>
      {loading && <Loading />}
    </div>
  </>
}
