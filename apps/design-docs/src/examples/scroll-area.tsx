/*
 * [INPUT]: Shared scroll-area implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { ScrollArea } from '@boai/ui/scroll-area'
export default function Example() {
  return (
    <ScrollArea className="h-48 w-full">
      <div className="p-4">
        {Array.from({ length: 16 }, (_, index) => (
          <p key={index}>内容行 {index + 1}</p>
        ))}
      </div>
    </ScrollArea>
  )
}
