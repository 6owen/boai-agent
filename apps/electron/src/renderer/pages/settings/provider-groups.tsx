/* Provider catalog sections share the sidebar drag and collapse controls. Only presentation preferences are stored. */
import { useEffect, useState, type ReactNode } from 'react'
import { DragList, DragListItem, type ListMove } from '@/components/common/drag-list'
import { ChevronRight, Sparkles, Terminal } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'

const storageKey = 'boai.providers.sidebar-groups'
const groupIds = ['api', 'local'] as const
type GroupId = typeof groupIds[number]
type Group = { id: GroupId; open: boolean }

function readGroups(): Group[] {
  let saved: unknown
  try { saved = JSON.parse(localStorage.getItem(storageKey) ?? '[]') } catch { /* Use the default layout. */ }
  const groups: Group[] = []
  if (Array.isArray(saved)) {
    for (const item of saved) {
      if (groupIds.includes(item?.id) && !groups.some(group => group.id === item.id)) {
        groups.push({ id: item.id, open: item.open !== false })
      }
    }
  }
  for (const id of groupIds) {
    if (!groups.some(group => group.id === id)) groups.push({ id, open: true })
  }
  return groups
}

export function ProviderGroups({ providers, agents, importAction }: { providers: ReactNode[]; agents: ReactNode[]; importAction: ReactNode }) {
  const [groups, setGroups] = useState(readGroups)
  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(groups)) } catch { /* Optional layout preference. */ }
  }, [groups])
  const move = ({ id, targetId, placement }: ListMove) => setGroups(current => {
    const moved = current.find(group => group.id === id)
    if (!moved) return current
    const next = current.filter(group => group !== moved)
    const target = next.findIndex(group => group.id === targetId)
    if (target < 0) return current
    next.splice(target + (placement === 'after' ? 1 : 0), 0, moved)
    return next
  })
  return <DragList ids={groups.map(group => group.id)} onMove={move}>
    {groups.map(({ id, open }) => {
      const api = id === 'api'
      const label = api ? '模型 API' : '本机 Agent'
      const rows = api ? providers : agents
      return <Collapsible key={id} open={open} onOpenChange={value => setGroups(current => current.map(group => group.id === id ? { id, open: value } : group))}>
        <DragListItem id={id}>{({ dragProps }) =>
          <CollapsibleTrigger render={<Button {...dragProps} variant="ghost" size="content" className="conversation-section-heading contact-manager-filter-heading" aria-label={label} />}>
            {api ? <Sparkles /> : <Terminal />}<span>{label}</span><span className="contacts-count ml-auto">{rows.length}</span><ChevronRight style={{ marginLeft: 0 }} />
          </CollapsibleTrigger>}
        </DragListItem>
        <CollapsibleContent><div className="contact-manager-submenu">
          {rows}
          {api ? importAction : !rows.length && <p className="field-hint">暂无本机 Agent</p>}
        </div></CollapsibleContent>
      </Collapsible>
    })}
  </DragList>
}
