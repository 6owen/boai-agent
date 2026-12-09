/*
 * [INPUT]: Shared command implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { useState } from 'react'
import * as K from '@boai/ui/command'
export default function Example() {
  const [action, setAction] = useState('尚未选择')
  return (
    <div className="example-stack">
      <K.Command>
        <K.CommandInput placeholder="搜索操作…" />
        <K.CommandList>
          <K.CommandEmpty>没有匹配操作</K.CommandEmpty>
          <K.CommandGroup heading="常用操作">
            {['新建文件', '打开设置', '查看帮助'].map((item) => (
              <K.CommandItem key={item} onSelect={() => setAction(item)}>
                {item}
              </K.CommandItem>
            ))}
          </K.CommandGroup>
        </K.CommandList>
      </K.Command>
      <output aria-live="polite">{action}</output>
    </div>
  )
}
