/*
 * [INPUT]: Shared switch implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { Switch } from '@boai/ui/switch'
export default function Example() {
  return (
    <div className="example-stack">
      <label className="example-row">
        <Switch defaultChecked />
        接收通知
      </label>
      <label className="example-row">
        <Switch />
        自动更新
      </label>
      <label className="example-row">
        <Switch disabled />
        不可用
      </label>
    </div>
  )
}
