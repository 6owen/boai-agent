/*
 * [INPUT]: Shared textarea implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { Textarea } from '@boai/ui/textarea'
export default function Example() {
  return (
    <div className="example-stack">
      <Textarea aria-label="项目说明" placeholder="记录一些想法…" rows={3} />
      <Textarea aria-label="禁用说明" placeholder="不可编辑" disabled />
    </div>
  )
}
