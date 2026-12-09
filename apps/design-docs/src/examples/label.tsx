/*
 * [INPUT]: Shared label implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { Label } from '@boai/ui/label'
import { Input } from '@boai/ui/input'
export default function Example() {
  return (
    <div className="example-stack">
      <Label htmlFor="label-example">项目名称</Label>
      <Input id="label-example" placeholder="带关联标签的输入" />
    </div>
  )
}
