/*
 * [INPUT]: Shared collapsible implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { Button } from '@boai/ui/button'
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from '@boai/ui/collapsible'
export default function Example() {
  return (
    <div className="example-stack">
      <Collapsible>
        <CollapsibleTrigger render={<Button variant="secondary" />}>
          高级选项
        </CollapsibleTrigger>
        <CollapsibleContent>
          <p>折叠区域保留原语的展开、焦点与键盘行为。</p>
        </CollapsibleContent>
      </Collapsible>
    </div>
  )
}
