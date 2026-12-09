/*
 * [INPUT]: Shared direction implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { DirectionProvider } from '@boai/ui/direction'
export default function Example() {
  return (
    <div className="example-stack">
      <DirectionProvider direction="ltr">
        <div dir="ltr">LTR → Design with care.</div>
      </DirectionProvider>
      <DirectionProvider direction="rtl">
        <div dir="rtl">RTL ← مرحباً بالعالم</div>
      </DirectionProvider>
    </div>
  )
}
