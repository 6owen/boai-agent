/*
 * [INPUT]: Shared scroll-fade implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { ScrollFade } from '@boai/ui/scroll-fade'
export default function Example() {
  return (
    <div className="example-stack">
      <ScrollFade className="h-24 overflow-auto">
        {Array.from({ length: 8 }, (_, index) => (
          <p key={index}>渐隐滚动内容 {index + 1}</p>
        ))}
      </ScrollFade>
    </div>
  )
}
