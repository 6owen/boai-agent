/*
 * [INPUT]: Shared field implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import { Field, FieldLabel, FieldDescription } from '@boai/ui/field'
import { Input } from '@boai/ui/input'
export default function Example() {
  return (
    <div className="example-stack">
      <Field>
        <FieldLabel htmlFor="field-name">项目名称</FieldLabel>
        <Input id="field-name" placeholder="名称" />
        <FieldDescription>用于在列表中辨认项目。</FieldDescription>
      </Field>
      <Field data-invalid>
        <FieldLabel htmlFor="field-error">必填名称</FieldLabel>
        <Input id="field-error" aria-invalid placeholder="请输入名称" />
        <FieldDescription className="text-destructive">
          名称不能为空。
        </FieldDescription>
      </Field>
    </div>
  )
}
