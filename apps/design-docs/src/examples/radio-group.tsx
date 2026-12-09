/*
 * [INPUT]: Shared radio-group implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { RadioGroup, RadioGroupItem } from '@boai/ui/radio-group'
export default function Example() {
  return (
    <div className="example-stack">
      <RadioGroup defaultValue="daily" aria-label="频率">
        <label className="example-row">
          <RadioGroupItem value="daily" />
          每天
        </label>
        <label className="example-row">
          <RadioGroupItem value="weekly" />
          每周
        </label>
      </RadioGroup>
    </div>
  )
}
