/*
 * [INPUT]: Shared toggle-group implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { ToggleGroup, ToggleGroupItem } from '@boai/ui/toggle-group'
export default function Example() {
  return (
    <div className="example-stack">
      <ToggleGroup multiple defaultValue={['left']}>
        <ToggleGroupItem value="left" aria-label="左对齐">
          左
        </ToggleGroupItem>
        <ToggleGroupItem value="center" aria-label="居中">
          中
        </ToggleGroupItem>
        <ToggleGroupItem value="right" aria-label="右对齐">
          右
        </ToggleGroupItem>
      </ToggleGroup>
    </div>
  )
}
