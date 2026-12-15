/*
 * [INPUT]: Shared toggle implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { Toggle } from '@boai/ui/toggle'
export default function Example() {
  return (
    <div className="example-row">
      <Toggle aria-label="粗体">B</Toggle>
      <Toggle aria-label="斜体" variant="outline">
        I
      </Toggle>
      <Toggle aria-label="禁用切换" disabled>
        禁用
      </Toggle>
    </div>
  )
}
