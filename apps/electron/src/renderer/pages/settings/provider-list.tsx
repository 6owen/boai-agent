/* API provider rows use the same drag targets and keyboard gestures as the schedule list. */
import { useEffect, useState } from 'react'
import { connectionPresetIds } from '@boai/shared/domain'
import { DragList, DragListItem, type ListMove } from '@/components/common/drag-list'
import { presets, ProviderMark } from '@/components/connection-provider-icon'
import { ChevronRight, Sparkles } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'

const providerIds = connectionPresetIds.filter(id => id !== 'openai-compatible')
export type ProviderId = typeof providerIds[number]
const orderKey = 'boai.providers.sidebar-order'
const groupsKey = 'boai.providers.sidebar-groups'

function readOrder(): ProviderId[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(orderKey) ?? '[]')
    if (Array.isArray(saved)) return [...new Set([...saved.filter((id): id is ProviderId => providerIds.includes(id)), ...providerIds])]
  } catch { /* Use catalog order when preferences are unavailable. */ }
  return providerIds
}

function readOpen(): boolean {
  try {
    const groups = JSON.parse(localStorage.getItem(groupsKey) ?? '[]')
    return !Array.isArray(groups) || groups.find(group => group?.id === 'api')?.open !== false
  } catch { return true }
}

export function ProviderList({ query, selected, disabled, onSelect }: {
  query: string; selected: ProviderId; disabled: boolean; onSelect(id: ProviderId): void
}) {
  const [order, setOrder] = useState(readOrder)
  const [open, setOpen] = useState(readOpen)
  useEffect(() => { try { localStorage.setItem(orderKey, JSON.stringify(order)) } catch { /* Optional display preference. */ } }, [order])
  useEffect(() => { try { localStorage.setItem(groupsKey, JSON.stringify([{ id: 'api', open }])) } catch { /* Optional display preference. */ } }, [open])
  const term = query.trim().toLowerCase()
  const visible = order.filter(id => (presets[id].label + ' ' + id).toLowerCase().includes(term))
  const move = ({ id, targetId, placement }: ListMove) => setOrder(previous => {
    const source = previous.find(item => item === id)
    if (!source) return previous
    const next = previous.filter(item => item !== source)
    const target = next.findIndex(item => item === targetId)
    if (target < 0) return previous
    next.splice(target + (placement === 'after' ? 1 : 0), 0, source)
    return next
  })
  return <div className="px-3 pb-5">
    {visible.length > 0 ? <Collapsible open={!!term || open} onOpenChange={value => { if (!term) setOpen(value) }}>
      <CollapsibleTrigger disabled={!!term} render={<Button variant="ghost" size="content" className="conversation-section-heading contact-manager-filter-heading" aria-label="模型 API" />}>
        <Sparkles /><span>模型 API</span><span className="contacts-count ml-auto">{visible.length}</span><ChevronRight style={{ marginLeft: 0 }} />
      </CollapsibleTrigger>
      <CollapsibleContent><div className="contact-manager-submenu">
        <DragList ids={visible} disabled={disabled} onMove={move}>
          {visible.map(id => <DragListItem key={id} id={id}>{({ dragProps, dragging }) =>
            <Button {...dragProps} variant="ghost" size="content" className={`contact-manager-menu${dragging ? ' drag-list-dragging' : ''}`}
              aria-pressed={selected === id} disabled={disabled} onClick={() => { if (!dragging) onSelect(id) }}>
              <ProviderMark preset={presets[id]} /><span className="truncate">{presets[id].label}</span>
            </Button>}
          </DragListItem>)}
        </DragList>
      </div></CollapsibleContent>
    </Collapsible> : <p className="field-hint px-2">没有匹配的服务商</p>}
  </div>
}
