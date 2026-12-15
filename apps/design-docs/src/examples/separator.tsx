/*
 * [INPUT]: Shared separator implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { Separator } from '@boai/ui/separator'
export default function Example() {
  return (
    <div className="example-stack">
      <div>水平分割线</div>
      <Separator />
      <div className="example-row h-8">
        <span>左侧</span>
        <Separator orientation="vertical" />
        <span>右侧</span>
      </div>
    </div>
  )
}
