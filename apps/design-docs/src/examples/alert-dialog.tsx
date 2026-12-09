/*
 * [INPUT]: Shared alert-dialog implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { useState } from 'react'
import { Button } from '@boai/ui/button'
import * as A from '@boai/ui/alert-dialog'
export default function Example() {
  const [removed, setRemoved] = useState(false)
  return (
    <div className="example-stack">
      <A.AlertDialog>
        <A.AlertDialogTrigger render={<Button variant="destructive" />}>
          确认移除
        </A.AlertDialogTrigger>
        <A.AlertDialogContent>
          <A.AlertDialogHeader>
            <A.AlertDialogTitle>移除示例项目？</A.AlertDialogTitle>
            <A.AlertDialogDescription>
              仅修改当前预览状态。
            </A.AlertDialogDescription>
          </A.AlertDialogHeader>
          <A.AlertDialogFooter>
            <A.AlertDialogCancel>取消</A.AlertDialogCancel>
            <A.AlertDialogAction onClick={() => setRemoved(true)}>
              移除
            </A.AlertDialogAction>
          </A.AlertDialogFooter>
        </A.AlertDialogContent>
      </A.AlertDialog>
      <output>{removed ? '已移除' : '项目存在'}</output>
    </div>
  )
}
