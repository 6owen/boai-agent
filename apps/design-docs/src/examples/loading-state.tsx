/*
 * [INPUT]: Shared loading-state implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { LoadingState } from '@boai/ui/loading-state'
export default function Example() {
  return (
    <div className="example-stack">
      {(['Drive', 'Dots', 'Orbit'] as const).map((variant) => (
        <LoadingState
          key={variant}
          variant={variant}
          label={`${variant} 演示`}
          active
          working
        />
      ))}
    </div>
  )
}
