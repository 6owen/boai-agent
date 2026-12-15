/*
 * [INPUT]: Shared attachment implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import * as A from '@boai/ui/attachment'
export default function Example() {
  return (
    <A.AttachmentGroup>
      {(['idle', 'uploading', 'error', 'done'] as const).map((state) => (
        <A.Attachment state={state} size="sm" key={state}>
          <A.AttachmentMedia>◇</A.AttachmentMedia>
          <A.AttachmentContent>
            <A.AttachmentTitle>设计说明.md</A.AttachmentTitle>
            <A.AttachmentDescription>{state}</A.AttachmentDescription>
          </A.AttachmentContent>
        </A.Attachment>
      ))}
    </A.AttachmentGroup>
  )
}
