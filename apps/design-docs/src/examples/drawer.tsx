/*
 * [INPUT]: Shared drawer implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { Button } from '@boai/ui/button'
import * as W from '@boai/ui/drawer'
export default function Example() {
  return (
    <div className="example-stack">
      <W.Drawer>
        <W.DrawerTrigger render={<Button variant="secondary" />}>
          打开 Drawer
        </W.DrawerTrigger>
        <W.DrawerContent>
          <W.DrawerHeader>
            <W.DrawerTitle>更多操作</W.DrawerTitle>
            <W.DrawerDescription>支持拖动手柄关闭。</W.DrawerDescription>
          </W.DrawerHeader>
          <W.DrawerFooter>
            <W.DrawerClose render={<Button />}>完成</W.DrawerClose>
          </W.DrawerFooter>
        </W.DrawerContent>
      </W.Drawer>
    </div>
  )
}
