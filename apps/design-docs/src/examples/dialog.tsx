/*
 * [INPUT]: Shared dialog implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { Button } from '@boai/ui/button'
import { Input } from '@boai/ui/input'
import * as D from '@boai/ui/dialog'
export default function Example() {
  return (
    <div className="example-stack">
      <D.Dialog>
        <D.DialogTrigger render={<Button />}>打开 Dialog</D.DialogTrigger>
        <D.DialogContent>
          <D.DialogHeader>
            <D.DialogTitle>项目名称</D.DialogTitle>
            <D.DialogDescription>
              尝试输入、Tab 切换焦点，以及按 Escape 关闭。
            </D.DialogDescription>
          </D.DialogHeader>
          <Input aria-label="项目名称" defaultValue="设计系统" />
          <D.DialogFooter>
            <D.DialogClose render={<Button variant="secondary" />}>
              关闭
            </D.DialogClose>
          </D.DialogFooter>
        </D.DialogContent>
      </D.Dialog>
    </div>
  )
}
