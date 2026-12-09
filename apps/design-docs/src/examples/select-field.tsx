/*
 * [INPUT]: Shared select-field implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { useState } from 'react'
import { SelectField } from '@boai/ui/select-field'
export default function Example() {
  const [value, setValue] = useState('design')
  return (
    <SelectField
      aria-label="项目角色"
      value={value}
      onValueChange={setValue}
      options={[
        { value: 'design', label: '设计' },
        { value: 'engineering', label: '工程' },
      ]}
    />
  )
}
