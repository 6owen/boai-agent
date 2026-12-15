/*
 * [INPUT]: Shared tooltip implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { Button } from '@boai/ui/button'
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from '@boai/ui/tooltip'
export default function Example() {
  return (
    <div className="example-stack">
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger render={<Button variant="secondary" />}>
            Tooltip
          </TooltipTrigger>
          <TooltipContent>辅助说明，键盘聚焦也可查看</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    </div>
  )
}
