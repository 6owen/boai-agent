/*
 * [INPUT]: Shared button-group implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { Button } from '@boai/ui/button'
import { ButtonGroup, ButtonGroupSeparator } from '@boai/ui/button-group'
export default function Example() {
  return (
    <div className="example-stack">
      <ButtonGroup>
        <Button variant="secondary">上一个</Button>
        <ButtonGroupSeparator />
        <Button variant="secondary">下一个</Button>
      </ButtonGroup>
    </div>
  )
}
