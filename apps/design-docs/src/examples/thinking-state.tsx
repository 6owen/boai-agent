/*
 * [INPUT]: Shared thinking-state implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { useState } from 'react'
import { ThinkingState } from '@boai/ui/thinking-state'
export default function Example() {
  const [open, setOpen] = useState(false)
  return (
    <ThinkingState open={open} onOpenChange={setOpen} working active>
      <p>正在整理项目资料。</p>
    </ThinkingState>
  )
}
