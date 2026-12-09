/*
 * [INPUT]: Shared select implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@boai/ui/select'
export default function Example() {
  return (
    <Select defaultValue="design">
      <SelectTrigger aria-label="角色">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="design">设计</SelectItem>
        <SelectItem value="engineering">工程</SelectItem>
        <SelectItem value="product">产品</SelectItem>
      </SelectContent>
    </Select>
  )
}
