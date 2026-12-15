/*
 * [INPUT]: Shared number-field implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { NumberField } from '@boai/ui/number-field'
export default function Example() {
  return (
    <div className="example-stack">
      <NumberField
        aria-label="人数"
        defaultValue={3}
        minValue={1}
        maxValue={10}
      />
      <NumberField aria-label="禁用人数" defaultValue={3} isDisabled />
    </div>
  )
}
