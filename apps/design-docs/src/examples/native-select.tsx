/*
 * [INPUT]: Shared native-select implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { NativeSelect, NativeSelectOption } from '@boai/ui/native-select'
export default function Example() {
  const options = ['设计', '工程', '产品']
  return (
    <div className="example-stack">
      <label>
        原生选择
        <NativeSelect aria-label="原生选择">
          {options.map((item) => (
            <NativeSelectOption key={item}>{item}</NativeSelectOption>
          ))}
        </NativeSelect>
      </label>
    </div>
  )
}
