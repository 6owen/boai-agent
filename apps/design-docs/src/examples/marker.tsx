/*
 * [INPUT]: Shared marker implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { Marker, MarkerIcon, MarkerContent } from '@boai/ui/marker'
export default function Example() {
  return (
    <div className="example-stack">
      <Marker>
        <MarkerIcon>●</MarkerIcon>
        <MarkerContent>新内容</MarkerContent>
      </Marker>
    </div>
  )
}
