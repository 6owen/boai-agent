/*
 * [INPUT]: Shared popconfirm implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { useState } from 'react'
import { Button } from '@boai/ui/button'
import { Popconfirm } from '@boai/ui/popconfirm'
export default function Example() {
  const [open, setOpen] = useState(false),
    [removed, setRemoved] = useState(false)
  return (
    <div className="example-stack">
      <Popconfirm
        trigger={<Button variant="destructive">移除标签</Button>}
        title="移除这个标签？"
        open={open}
        onOpenChange={setOpen}
        destructive
        onConfirm={() => {
          setRemoved(true)
          setOpen(false)
        }}
      />
      <output>{removed ? '标签已移除' : '标签仍在'}</output>
    </div>
  )
}
