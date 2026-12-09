/*
 * [INPUT]: Shared checkbox implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { Checkbox } from '@boai/ui/checkbox'
export default function Example() {
  return (
    <div className="example-stack">
      <label className="example-row">
        <Checkbox defaultChecked />
        接收通知
      </label>
      <label className="example-row">
        <Checkbox />
        未选中
      </label>
      <label className="example-row">
        <Checkbox disabled />
        已禁用
      </label>
    </div>
  )
}
