/*
 * [INPUT]: Shared progress implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { useState } from 'react'
import { Progress, ProgressLabel, ProgressValue } from '@boai/ui/progress'
import { Button } from '@boai/ui/button'
export default function Example() {
  const [value, setValue] = useState(30)
  return (
    <div className="example-stack">
      <Progress value={value}>
        <ProgressLabel>进度</ProgressLabel>
        <ProgressValue />
      </Progress>
      <Button
        variant="secondary"
        onClick={() => setValue(value >= 100 ? 0 : value + 10)}
      >
        推进进度
      </Button>
    </div>
  )
}
