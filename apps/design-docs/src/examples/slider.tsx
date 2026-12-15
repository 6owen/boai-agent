/*
 * [INPUT]: Shared slider implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { useState } from 'react'
import { Slider } from '@boai/ui/slider'
export default function Example() {
  const [value, setValue] = useState<number[]>([40])
  return (
    <div className="example-stack">
      <Slider
        aria-label="音量"
        value={value}
        onValueChange={(next) => setValue(Array.isArray(next) ? next : [next])}
      />
      <output>音量：{value[0]}</output>
      <Slider aria-label="禁用音量" defaultValue={[25]} disabled />
    </div>
  )
}
