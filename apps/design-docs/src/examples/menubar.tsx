/*
 * [INPUT]: Shared menubar implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { useState } from 'react'
import * as M from '@boai/ui/menubar'
export default function Example() {
  const [action, setAction] = useState('尚未选择')
  return (
    <div className="example-stack">
      <M.Menubar>
        <M.MenubarMenu>
          <M.MenubarTrigger>文件</M.MenubarTrigger>
          <M.MenubarContent>
            <M.MenubarItem onClick={() => setAction('新建')}>
              新建
            </M.MenubarItem>
          </M.MenubarContent>
        </M.MenubarMenu>
        <M.MenubarMenu>
          <M.MenubarTrigger>编辑</M.MenubarTrigger>
          <M.MenubarContent>
            <M.MenubarItem onClick={() => setAction('撤销')}>
              撤销
            </M.MenubarItem>
          </M.MenubarContent>
        </M.MenubarMenu>
      </M.Menubar>
      <output aria-live="polite">{action}</output>
    </div>
  )
}
