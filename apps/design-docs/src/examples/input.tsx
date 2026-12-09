/*
 * [INPUT]: Shared input implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { Input } from '@boai/ui/input'
export default function Example() {
  return (
    <div className="example-stack example-form">
      <Input aria-label="项目名称" placeholder="项目名称" />
      <Input aria-label="只读输入" value="只读内容" readOnly />
      <Input aria-label="禁用输入" placeholder="不可编辑" disabled />
    </div>
  )
}
