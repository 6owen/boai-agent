/*
 * [INPUT]: Shared popover implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { Button } from '@boai/ui/button'
import { Input } from '@boai/ui/input'
import { Popover, PopoverTrigger, PopoverContent } from '@boai/ui/popover'
export default function Example() {
  return (
    <div className="example-stack">
      <Popover>
        <PopoverTrigger render={<Button />}>打开 Popover</PopoverTrigger>
        <PopoverContent>
          <label>
            显示名称
            <Input aria-label="显示名称" defaultValue="BOAI" />
          </label>
        </PopoverContent>
      </Popover>
    </div>
  )
}
