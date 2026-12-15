/*
 * [INPUT]: Shared dropdown-menu implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { useState } from 'react'
import { Button } from '@boai/ui/button'
import * as D from '@boai/ui/dropdown-menu'
export default function Example() {
  const [action, setAction] = useState('尚未选择')
  return (
    <div className="example-stack">
      <D.DropdownMenu>
        <D.DropdownMenuTrigger render={<Button />}>
          项目菜单
        </D.DropdownMenuTrigger>
        <D.DropdownMenuContent>
          <D.DropdownMenuGroup>
            <D.DropdownMenuLabel>项目</D.DropdownMenuLabel>
            <D.DropdownMenuItem onClick={() => setAction('重命名')}>
              重命名
            </D.DropdownMenuItem>
            <D.DropdownMenuSeparator />
            <D.DropdownMenuItem disabled>不可用操作</D.DropdownMenuItem>
            <D.DropdownMenuCheckboxItem defaultChecked>
              显示预览
            </D.DropdownMenuCheckboxItem>
          </D.DropdownMenuGroup>
        </D.DropdownMenuContent>
      </D.DropdownMenu>
      <output aria-live="polite">{action}</output>
    </div>
  )
}
