/*
 * [INPUT]: Shared aspect-ratio implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { AspectRatio } from '@boai/ui/aspect-ratio'
export default function Example() {
  return (
    <div className="example-stack">
      <AspectRatio
        ratio={16 / 9}
        className="flex items-center justify-center bg-muted"
      >
        16 : 9
      </AspectRatio>
    </div>
  )
}
