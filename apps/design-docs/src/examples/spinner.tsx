/*
 * [INPUT]: Shared spinner implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { Spinner } from '@boai/ui/spinner'
export default function Example() {
  return (
    <div className="example-row">
      <Spinner className="size-4" aria-label="小号加载" />
      <Spinner className="size-6" aria-label="中号加载" />
      <Spinner className="size-8" aria-label="大号加载" />
    </div>
  )
}
