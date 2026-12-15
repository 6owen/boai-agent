/*
 * [INPUT]: Shared bubble implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { Bubble, BubbleContent } from '@boai/ui/bubble'
export default function Example() {
  return (
    <div className="example-stack">
      <Bubble variant="secondary" align="end">
        <BubbleContent>这是一条消息。</BubbleContent>
      </Bubble>
      <Bubble variant="ghost" align="start">
        <BubbleContent>这是另一条消息。</BubbleContent>
      </Bubble>
    </div>
  )
}
