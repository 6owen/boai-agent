/*
 * [INPUT]: Shared context-menu implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { useState } from 'react'
import * as C from '@boai/ui/context-menu'
export default function Example() {
  const [action, setAction] = useState('尚未选择')
  return (
    <div className="example-stack">
      <C.ContextMenu>
        <C.ContextMenuTrigger className="example-context-target">
          在这里单击右键
        </C.ContextMenuTrigger>
        <C.ContextMenuContent>
          <C.ContextMenuItem onClick={() => setAction('复制')}>
            复制
          </C.ContextMenuItem>
          <C.ContextMenuItem onClick={() => setAction('粘贴')}>
            粘贴
          </C.ContextMenuItem>
        </C.ContextMenuContent>
      </C.ContextMenu>
      <output aria-live="polite">{action}</output>
    </div>
  )
}
