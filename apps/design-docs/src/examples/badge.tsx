/*
 * [INPUT]: Shared badge implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { Badge } from '@boai/ui/badge'
export default function Example() {
  return (
    <div className="example-row">
      <Badge>默认</Badge>
      <Badge variant="secondary">次要</Badge>
      <Badge variant="outline">描边</Badge>
      <Badge variant="destructive">危险</Badge>
    </div>
  )
}
