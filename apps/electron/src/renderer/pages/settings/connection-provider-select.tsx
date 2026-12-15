/* Provider choice in the connection form. The selected brand is independent of a custom endpoint. */
import { connectionPresetIds, type ConnectionPresetId } from '@boai/shared/domain'
import { presets, ProviderMark } from '@/components/connection-provider-icon'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

const optionLabel = (value: ConnectionPresetId) => value === 'openai-compatible' ? '自定义（OpenAI 兼容）' : presets[value].label
const items = connectionPresetIds.map(value => ({ value, label: optionLabel(value) }))

function ProviderLabel({ id }: { id: ConnectionPresetId }) {
  return <span className="connection-provider-choice inline-flex items-center gap-2"><ProviderMark preset={presets[id]} />{optionLabel(id)}</span>
}

export function ConnectionProviderSelect({ id, value, disabled, onChange }: {
  id: string; value: ConnectionPresetId; disabled: boolean; onChange(value: ConnectionPresetId): void
}) {
  return <Select value={value} items={items} disabled={disabled} onValueChange={next => { if (next) onChange(next) }}>
    <SelectTrigger id={id} aria-label="服务商" className="w-full min-w-0">
      <SelectValue><ProviderLabel id={value} /></SelectValue>
    </SelectTrigger>
    <SelectContent align="start" alignItemWithTrigger={false}><SelectGroup>
      {items.map(item => <SelectItem key={item.value} value={item.value} label={item.label}><ProviderLabel id={item.value} /></SelectItem>)}
    </SelectGroup></SelectContent>
  </Select>
}
