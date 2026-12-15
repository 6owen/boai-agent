/*
 * [INPUT]: Shared hover-card implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import {
  HoverCard,
  HoverCardTrigger,
  HoverCardContent,
} from '@boai/ui/hover-card'
export default function Example() {
  return (
    <div className="example-stack">
      <HoverCard>
        <HoverCardTrigger href="#profile">悬停查看资料</HoverCardTrigger>
        <HoverCardContent>
          <strong>BOAI Design</strong>
          <p>可组合的工作界面组件。</p>
        </HoverCardContent>
      </HoverCard>
    </div>
  )
}
