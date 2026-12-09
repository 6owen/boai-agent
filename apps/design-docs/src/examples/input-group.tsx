/*
 * [INPUT]: Shared input-group implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@boai/ui/input-group'
export default function Example() {
  return (
    <div className="example-stack">
      <label>
        站点地址
        <InputGroup>
          <InputGroupAddon>
            <InputGroupText>https://</InputGroupText>
          </InputGroupAddon>
          <InputGroupInput aria-label="站点地址" placeholder="boai.example" />
        </InputGroup>
      </label>
    </div>
  )
}
