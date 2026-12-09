/*
 * [INPUT]: Shared avatar implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { Avatar, AvatarFallback, AvatarImage } from '@boai/ui/avatar'
export default function Example() {
  return (
    <div className="example-stack">
      <Avatar>
        <AvatarImage
          src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' fill='%23465fff'/%3E%3Ctext x='20' y='27' text-anchor='middle' fill='white' font-size='22'%3EB%3C/text%3E%3C/svg%3E"
          alt="BOAI 示例头像"
        />
        <AvatarFallback>B</AvatarFallback>
      </Avatar>
    </div>
  )
}
